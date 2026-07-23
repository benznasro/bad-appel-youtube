const VID_X = 4;
const VID_Y = 3;
const FRAME_COUNT = 6955;
const FRAMERATE = 35;
const FILE_PATH = "E:/projects/bad apple me"; 

const imgs = document.querySelectorAll(".shh");
const audio = document.getElementById('myAudio');

let currentFrame = -1;


const imgElements = [];
for (let j = 0; j < VID_Y; ++j) {
    for (let i = 0; i < VID_X; ++i) {
        const index = (j * VID_X) + i;
        imgElements.push({
            thumb: imgs[index * 2],
            channel: imgs[index * 2 + 1],
            j, i
        });
    }
}

function update_frame(targetFrame) {
    if (targetFrame === currentFrame) return; 
    currentFrame = targetFrame;

    const frameFolder = `${FILE_PATH}/frame_output/frame_parts/${currentFrame + 1}`;

    for (let idx = 0; idx < imgElements.length; ++idx) {
        const item = imgElements[idx];
        
        if (item.thumb) {
            item.thumb.src = `${frameFolder}/${item.j},${item.i}thumb.jpg`;
        }
        if (item.channel) {
            item.channel.src = `${frameFolder}/${item.j},${item.i}channel.jpg`;
        }
    }
}

function renderLoop() {
    if (!audio.paused) {
     
        const calculatedFrame = Math.floor(audio.currentTime * FRAMERATE) % FRAME_COUNT;
        update_frame(calculatedFrame);
    }
    
    
    requestAnimationFrame(renderLoop);
}


audio.play().then(() => {
    requestAnimationFrame(renderLoop);
});