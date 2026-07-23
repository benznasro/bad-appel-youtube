const { spawn } = require("child_process");
const fs = require("fs");
const sharp = require("sharp");
const path = require("path");

// Disable Sharp internal cache to optimize memory footprint during streaming
sharp.cache(false);

const CONFIG_PATH = __dirname;
const VIDEO_IN = "input.mp4";

const vid_x = 4;
const vid_y = 3;

const THUMBNAIL_WIDTH = 281;
const THUMBNAIL_HEIGHT = 158;

const CHANNEL_WIDTH = 36;
const CHANNEL_HEIGHT = 36;

const HORIZONTAL_MARGIN = 16;
const VERTICAL_MARGIN = 86;
const VERTICAL_MINOR = 12;

// Maximum concurrent frame slice operations allowed in memory
const MAX_CONCURRENT_FRAMES = 8;

const videoPath = path.join(CONFIG_PATH, "video_input", VIDEO_IN);
const framePartsDir = path.join(CONFIG_PATH, "frame_output", "frame_parts");

if (!fs.existsSync(framePartsDir)) {
    fs.mkdirSync(framePartsDir, { recursive: true });
}

const PIXEL_WIDTH = (HORIZONTAL_MARGIN * (vid_x - 1)) + (THUMBNAIL_WIDTH * vid_x);
const PIXEL_HEIGHT = (VERTICAL_MARGIN * (vid_y - 1)) + ((THUMBNAIL_HEIGHT + VERTICAL_MARGIN) * vid_y);

/**
 * Process a single frame buffer using parallel cropping tasks.
 */
async function processFrameBuffer(imageBuffer, frameIndex) {
    const sliced_out_path = path.join(framePartsDir, `${frameIndex}`);
    if (!fs.existsSync(sliced_out_path)) {
        fs.mkdirSync(sliced_out_path, { recursive: true });
    }

    // Resize initial frame buffer in fast execution mode
    const resizedBuffer = await sharp(imageBuffer, { limitInputPixels: false })
        .resize(PIXEL_WIDTH, PIXEL_HEIGHT, { fastShrinkOnLoad: true })
        .toBuffer();

    const tasks = [];

    for (let j = 0; j < vid_x; ++j) {
        for (let k = 0; k < vid_y; ++k) {
            const thumb_path = path.join(sliced_out_path, `${k},${j}thumb.jpg`);
            const channel_path = path.join(sliced_out_path, `${k},${j}channel.jpg`);

            const left = j * (THUMBNAIL_WIDTH + HORIZONTAL_MARGIN);
            const thumbTop = k * (THUMBNAIL_HEIGHT + VERTICAL_MARGIN);
            const channelTop = (THUMBNAIL_HEIGHT + VERTICAL_MINOR) + ((THUMBNAIL_HEIGHT + VERTICAL_MARGIN) * k);

            // Extract thumbnail
            tasks.push(
                sharp(resizedBuffer)
                    .extract({ left, top: thumbTop, width: THUMBNAIL_WIDTH, height: THUMBNAIL_HEIGHT })
                    .jpeg({ quality: 80, fastShrinkOnLoad: true })
                    .toFile(thumb_path)
            );

            // Extract channel avatar
            tasks.push(
                sharp(resizedBuffer)
                    .extract({ left, top: channelTop, width: CHANNEL_WIDTH, height: CHANNEL_HEIGHT })
                    .jpeg({ quality: 80, fastShrinkOnLoad: true })
                    .toFile(channel_path)
            );
        }
    }

    await Promise.all(tasks);
    console.log(`Processed frame [${frameIndex}]`);
}

/**
 * Non-blocking frame extraction with concurrency queue backpressure control.
 */
function startHighSpeedStreaming() {
    console.log("Starting high-performance parallel streaming pipeline...");

    const ffmpeg = spawn("ffmpeg", [
        "-i", videoPath,
        "-f", "image2pipe",
        "-vcodec", "mjpeg",
        "-q:v", "2",
        "-"
    ]);

    let bufferStream = Buffer.alloc(0);
    let frameIndex = 1;
    let activeWorkers = 0;

    ffmpeg.stdout.on("data", (chunk) => {
        bufferStream = Buffer.concat([bufferStream, chunk]);

        let start = 0;
        while (true) {
            const jpegStart = bufferStream.indexOf(Buffer.from([0xff, 0xd8]), start);
            const jpegEnd = bufferStream.indexOf(Buffer.from([0xff, 0xd9]), jpegStart);

            if (jpegStart !== -1 && jpegEnd !== -1) {
                const imageBuffer = bufferStream.subarray(jpegStart, jpegEnd + 2);
                bufferStream = bufferStream.subarray(jpegEnd + 2);
                start = 0;

                const currentFrameIndex = frameIndex++;
                activeWorkers++;

                // Trigger process asynchronously without completely blocking stdout stream
                processFrameBuffer(imageBuffer, currentFrameIndex).then(() => {
                    activeWorkers--;
                    if (activeWorkers < MAX_CONCURRENT_FRAMES && ffmpeg.stdout.isPaused()) {
                        ffmpeg.stdout.resume();
                    }
                });

                // Apply backpressure pause if max concurrency threshold is reached
                if (activeWorkers >= MAX_CONCURRENT_FRAMES) {
                    ffmpeg.stdout.pause();
                }
            } else {
                break;
            }
        }
    });

    ffmpeg.stderr.on("data", () => {});

    ffmpeg.on("close", () => {
        console.log("Stream parsing finished. Finalizing pending write tasks...");
    });
}

startHighSpeedStreaming();