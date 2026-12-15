import pymupdf, cv2, numpy as np, json, sys
PAGES=[19,35,37,44,45,71,74,75,101,102,103]
thr=float(sys.argv[1]) if len(sys.argv)>1 else 0.45
doc=pymupdf.open('deck.pdf'); Z=300/72
det=cv2.FaceDetectorYN.create('yunet.onnx','',(320,320),thr,0.3,5000)
extra=json.load(open('extra.json')) if __import__('os').path.exists('extra.json') else {}
boxes={}
for i in PAGES:
    pg=doc[i-1]; pix=pg.get_pixmap(matrix=pymupdf.Matrix(Z,Z))
    img=np.frombuffer(pix.samples,np.uint8).reshape(pix.h,pix.w,pix.n)[:,:,:3][:,:,::-1].copy()
    h,w=img.shape[:2]; det.setInputSize((w,h)); _,f=det.detect(img)
    bl=[]
    for r in (f if f is not None else []):
        x,y,bw,bh=[float(v)/Z for v in r[:4]]; p=0.35
        bl.append([x-bw*p,y-bh*p,x+bw*(1+p),y+bh*(1+p)])
    bl+=extra.get(str(i),[])
    boxes[i]=bl
json.dump(boxes,open('boxes.json','w'))
out=pymupdf.open('deck.pdf')
for i,bl in boxes.items():
    pg=out[i-1]; pix=pg.get_pixmap(matrix=pymupdf.Matrix(Z,Z))
    img=np.frombuffer(pix.samples,np.uint8).reshape(pix.h,pix.w,pix.n)[:,:,:3].copy()
    patches=[]
    for x0,y0,x1,y1 in bl:
        r=pymupdf.Rect(x0,y0,x1,y1)&pg.rect
        a,b,c,d=[int(v*Z) for v in (r.x0,r.y0,r.x1,r.y1)]
        crop=img[b:d,a:c]
        if crop.size==0: continue
        k=max(15,(min(crop.shape[:2])//3)|1)
        sm=cv2.resize(crop,(max(1,crop.shape[1]//12),max(1,crop.shape[0]//12)),interpolation=cv2.INTER_AREA)
        bl_=cv2.GaussianBlur(cv2.resize(sm,(crop.shape[1],crop.shape[0]),interpolation=cv2.INTER_LINEAR),(k,k),0)
        ok,buf=cv2.imencode('.png',bl_[:,:,::-1]); patches.append((r,buf.tobytes()))
        pg.add_redact_annot(r)
    pg.apply_redactions(images=pymupdf.PDF_REDACT_IMAGE_PIXELS,graphics=pymupdf.PDF_REDACT_LINE_ART_NONE,text=pymupdf.PDF_REDACT_TEXT_NONE)
    for r,b in patches: pg.insert_image(r,stream=b)
out.save('web.pdf',garbage=4,deflate=True,deflate_images=True)
for i in boxes:
    pix=out[i-1].get_pixmap(matrix=pymupdf.Matrix(1.6,1.6)); pix.save(f'wb_{i:03d}.png')
print({k:len(v) for k,v in boxes.items()})
