import pymupdf, io, sys
from PIL import Image
d=pymupdf.open(sys.argv[1]); done=set(); saved=0
for pno in range(len(d)):
    for info in d.get_page_images(pno, full=True):
        xref,smask=info[0],info[1]
        if xref in done: continue
        done.add(xref)
        raw=len(d.xref_stream_raw(xref))
        if raw<120_000: continue
        try:
            pix=pymupdf.Pixmap(d,xref)
            if pix.alpha or smask: continue
            if pix.n-pix.alpha>3: pix=pymupdf.Pixmap(pymupdf.csRGB,pix)
            im=Image.frombytes('RGB' if pix.n==3 else 'L',(pix.width,pix.height),pix.samples)
            m=max(im.size)
            if m>1500: im.thumbnail((1500,1500))
            b=io.BytesIO(); im.save(b,'JPEG',quality=78,optimize=False); nb=b.getvalue()
            if len(nb)<raw*0.85:
                d.update_stream(xref,nb,compress=False)
                d.xref_set_key(xref,'Filter','/DCTDecode'); d.xref_set_key(xref,'DecodeParms','null')
                d.xref_set_key(xref,'Width',str(im.size[0])); d.xref_set_key(xref,'Height',str(im.size[1]))
                d.xref_set_key(xref,'ColorSpace','/DeviceRGB' if im.mode=='RGB' else '/DeviceGray'); d.xref_set_key(xref,'BitsPerComponent','8')
                saved+=raw-len(nb)
        except Exception as e: print('skip',xref,e)
d.save(sys.argv[2],garbage=4,deflate=True)
print('saved MB',saved/1e6)
