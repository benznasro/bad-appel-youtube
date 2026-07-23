from PIL import Image
import os


img_path = 'input_3450.jpg' 
img = Image.open(img_path)
W, H = img.size  

COLS = 4
ROWS = 3
COL_GAP = 99  
ROW_GAP = 13  

w = int(351)
h = int(260)

os.makedirs('output_thumbs', exist_ok=True)


count = 0
for row in range(ROWS):
    for col in range(COLS):

        left = col * (w + COL_GAP)
        upper = row * (h + ROW_GAP)
        right = left + w
        lower = upper + h

        crop_img = img.crop((left, upper, right, lower))

        crop_img.save(f'output_thumbs/thumb_{count}.jpg')
        
        count += 1

print("done")