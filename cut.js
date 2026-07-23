const { spawn } = require("child_process");
const fs = require("fs");
const sharp = require("sharp");
const path = require("path");

// Define base project path and input file name
const CONFIG_PATH = __dirname;
const VIDEO_IN = "input.mp4";

// Define YouTube-style video grid structure (4 columns x 3 rows)
const vid_x = 4;
const vid_y = 3;

// Dimensions for cropped elements (in pixels)
const THUMBNAIL_WIDTH = 281;
const THUMBNAIL_HEIGHT = 158;

const CHANNEL_WIDTH = 36;
const CHANNEL_HEIGHT = 36;

// Layout spacing offsets (in pixels)
const HORIZONTAL_MARGIN = 16;
const VERTICAL_MARGIN = 86;
const VERTICAL_MINOR = 12;

// Resolve input video path and frame output directory
const videoPath = path.join(CONFIG_PATH, "video_input", VIDEO_IN);
const framePartsDir = path.join(CONFIG_PATH, "frame_output", "frame_parts");

// Ensure the main output directory exists
if (!fs.existsSync(framePartsDir)) {
    fs.mkdirSync(framePartsDir, { recursive: true });
}

// Calculate target dimensions for resized full canvas
const PIXEL_WIDTH = (HORIZONTAL_MARGIN * (vid_x - 1)) + (THUMBNAIL_WIDTH * vid_x);
const PIXEL_HEIGHT = (VERTICAL_MARGIN * (vid_y - 1)) + ((THUMBNAIL_HEIGHT + VERTICAL_MARGIN) * vid_y);

/**
 * Resizes a raw frame buffer and crops grid sub-thumbnails and channel avatars in parallel.
 * @param {Buffer} imageBuffer - Raw JPEG frame buffer emitted from FFmpeg stream.
 * @param {number} frameIndex - Current frame sequence number.
 */
async function processFrameBuffer(imageBuffer, frameIndex) {
    // Create dedicated subfolder for the current frame
    const sliced_out_path = path.join(framePartsDir, `${frameIndex}`);
    if (!fs.existsSync(sliced_out_path)) {
        fs.mkdirSync(sliced_out_path, { recursive: true });
    }

    // Resize the full frame to match grid dimensions
    const resizedBuffer = await sharp(imageBuffer)
        .resize(PIXEL_WIDTH, PIXEL_HEIGHT)
        .toBuffer();

    const tasks = [];

    // Iterate through the 4x3 grid matrix
    for (let j = 0; j < vid_x; ++j) {
        for (let k = 0; k < vid_y; ++k) {
            const thumb_path = path.join(sliced_out_path, `${k},${j}thumb.jpg`);
            const channel_path = path.join(sliced_out_path, `${k},${j}channel.jpg`);

            // Compute exact pixel coordinates for sub-crops
            const left = j * (THUMBNAIL_WIDTH + HORIZONTAL_MARGIN);
            const thumbTop = k * (THUMBNAIL_HEIGHT + VERTICAL_MARGIN);
            const channelTop = (THUMBNAIL_HEIGHT + VERTICAL_MINOR) + ((THUMBNAIL_HEIGHT + VERTICAL_MARGIN) * k);

            // Queue thumbnail extraction task
            tasks.push(
                sharp(resizedBuffer)
                    .extract({ left: left, top: thumbTop, width: THUMBNAIL_WIDTH, height: THUMBNAIL_HEIGHT })
                    .toFile(thumb_path)
            );

            // Queue channel avatar extraction task
            tasks.push(
                sharp(resizedBuffer)
                    .extract({ left: left, top: channelTop, width: CHANNEL_WIDTH, height: CHANNEL_HEIGHT })
                    .toFile(channel_path)
            );
        }
    }

    // Execute all crop/write operations concurrently
    await Promise.all(tasks);
    console.log(`Processed frame [${frameIndex}]`);
}

/**
 * Spawns an FFmpeg pipe to process frames directly in memory without writing master files to disk.
 */
function startStreaming() {
    console.log("Streaming and slicing frames directly...");

    // Spawn FFmpeg process streaming binary MJPEG output to stdout
    const ffmpeg = spawn("ffmpeg", [
        "-i", videoPath,
        "-f", "image2pipe",
        "-vcodec", "mjpeg",
        "-"
    ]);

    let bufferStream = Buffer.alloc(0);
    let frameIndex = 1;

    // Handle incoming data chunks from FFmpeg stream
    ffmpeg.stdout.on("data", async (chunk) => {
        bufferStream = Buffer.concat([bufferStream, chunk]);

        let start = 0;
        while (true) {
            // Identify JPEG start (0xFFD8) and end (0xFFD9) binary markers
            const jpegStart = bufferStream.indexOf(Buffer.from([0xff, 0xd8]), start);
            const jpegEnd = bufferStream.indexOf(Buffer.from([0xff, 0xd9]), jpegStart);

            // Extract complete JPEG frame once both markers are located
            if (jpegStart !== -1 && jpegEnd !== -1) {
                const imageBuffer = bufferStream.slice(jpegStart, jpegEnd + 2);
                bufferStream = bufferStream.slice(jpegEnd + 2);
                start = 0;

                // Pause stdout stream to process frame without overloading memory
                ffmpeg.stdout.pause();
                await processFrameBuffer(imageBuffer, frameIndex++);
                ffmpeg.stdout.resume();
            } else {
                break;
            }
        }
    });

    ffmpeg.stderr.on("data", (data) => {
        // Suppress standard log output
    });

    ffmpeg.on("close", (code) => {
        console.log("All frames processed directly from stream successfully.");
    });
}

// Start processing pipeline
startStreaming();