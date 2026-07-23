const VID_X = 4;
const VID_Y = 3;

const imgs = document.querySelectorAll(".shh");
const FILE_PATH = "file://" + "E:/projects/bad apple me";

function update_frame()
{
  let r=0;
  for(let i = 0; i < VID_X; ++i)
    {
        for(let j = 0; j < VID_Y; ++j)
        {
            //const channel_path =  FILE_PATH + "/frame_output/frame_parts/" + (frame + 1) + "/" + j + "," + i + "channel.jpg";
            const thumbnail_path = FILE_PATH + "/output_thumbs/" +"thumb_"+r+".jpg";
        
            //const index = (j * VID_X) + i + 0; 
            imgs[(r * 2) ].src = thumbnail_path; 
            //imgs[(index * 2) + 2].src = channel_path;
            r+=1;
        }
    }
}

update_frame();

function play_video()
{
    update_frame();
    ++frame;
    if(frame == FRAME_COUNT)
    {
        frame = 0;
    }
}