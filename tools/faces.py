import pymupdf, cv2, numpy as np, json
doc=pymupdf.open('deck.pdf'); Z=200/72
det=cv2.FaceDetectorYN.create('yunet.onnx','',(320,320),0.6,0.3,5000)
res={}
for i,pg in enumerate(doc,1):
    pix=pg.get_pixmap(matrix=pymupdf.Matrix(Z,Z)); img=np.frombuffer(pix.samples,np.uint8).reshape(pix.h,pix.w,pix.n)[:,:,:3][:,:,::-1].copy()
    h,w=img.shape[:2]; det.setInputSize((w,h)); _,f=det.detect(img)
    if f is not None:
        boxes=[[float(v)/Z for v in r[:4]]+[float(r[-1])] for r in f]
        res[i]=boxes
        for x,y,bw,bh,sc in boxes: cv2.rectangle(img,(int(x*Z),int(y*Z)),(int((x+bw)*Z),int((y+bh)*Z)),(0,0,255),3)
        cv2.imwrite(f'fd_{i:03d}.jpg',cv2.resize(img,(w//2,h//2)))
json.dump(res,open('faces.json','w'))
print({k:len(v) for k,v in res.items()})
