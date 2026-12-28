// Offline only. Pass the paths to Three r170 three.module.min.js and Playwright.
// node scripts/bake-birds.cjs path/to/three.module.min.js path/to/playwright
const fs = require('node:fs');
const { chromium } = require(require('node:path').resolve(process.argv[3]));
(async () => {
  const b = await chromium.launch({channel:'chrome', args:['--enable-unsafe-swiftshader']});
  try {
    const page = await b.newPage();
    await page.route('http://bake/**', r => r.fulfill(r.request().url().endsWith('.js')
      ? {body:fs.readFileSync(process.argv[2]),contentType:'text/javascript'}
      : {body:'<body></body>',contentType:'text/html'}));
    await page.goto('http://bake/');
    const data = await page.evaluate(async () => {
      const T = await import('/three.js');
      const renderer = new T.WebGLRenderer({alpha:true,antialias:true});
      renderer.setSize(320,320);
      const canvas=document.createElement('canvas');
      canvas.width=8*160; canvas.height=7*160;
      const ctx=canvas.getContext('2d');
      ctx.imageSmoothingQuality='high';
      const scene=new T.Scene();
      const camera=new T.OrthographicCamera(-72,72,72,-72,1,700);
      camera.position.set(44,245,137); camera.lookAt(0,0,0);
      scene.add(new T.HemisphereLight(0xfffcfa,0xb4a190,1.43));
      for(const [color,power,x,y,z] of [[0xffebce,3,-2,5,4],[0xddefff,2,2,3,-4]]){
        const light=new T.DirectionalLight(color,power);
        light.position.set(x,y,z);scene.add(light);
      }
      const sphere=new T.SphereGeometry(1,18,14);
      const mat=new Map();
      function part(parent,x,y,z,color,w,h,d){
        if(!mat.has(color))mat.set(color,new T.MeshStandardMaterial({color}));
        const mesh=color?new T.Mesh(sphere,mat.get(color)):new T.Group();
        mesh.position.set(x,y,z);
        if(color)mesh.scale.set(w,h,d);
        parent.add(mesh);return mesh;
      }
      const white=0xf5f2e7,grey=0x9eaabe,ink=0x152032,red=0xc82e16,blue=0x1265b8,gold=0xfbb426;
      for(const macaw of [false,true]){
        const body=part(scene,0,0,0);
        const base=macaw?red:white;
        part(body,0,0,0,base,18,8,7.3);
        part(body,0,4,0,macaw?0xae2314:grey,14,5,6.8);
        part(body,12,3,0,base,10,6,6);
        const head=part(body,17,6,0);
        part(head,0,0,0,base,7,6.8,6.2);
        if(macaw){
          part(head,6,0,0,0xf6d692,5,4,4).rotation.z=-.42;
          part(head,8,-2,0,ink,3.8,2.4,3.1).rotation.z=-.91;
        }else part(head,9,0,0,0xffa512,7.7,1.85,2.3);
        for(const s of [-1,1]){
          if(macaw)part(head,2,0,s*4.8,white,4,4,1.75);
          part(head,2,1,s*(macaw?6.4:5.7),ink,1.35,1.45,.85);
          part(head,2.5,1.45,s*(macaw?7.15:6.4),white,.39,.39,.3);
          part(body,-6,-6,s*3,macaw?ink:gold,5,1,1.2);
        }
        for(let i=-4;i<=4;i++){
          const len=macaw?23-2*Math.abs(i):13;
          const feather=part(body,-10-len*.72,1,i*1.04,macaw?(Math.abs(i)>2?blue:red):white,len,.95,1.6);
          feather.rotation.y=i*.065;
          feather.rotation.z=macaw?.13:.03;
        }
        const wings=[];
        for(const s of [-1,1]){
          const shoulder=part(body,6,3,s*4);
          const outer=part(shoulder,1,0,s*25);
          part(shoulder,-4,0,s*12,macaw?red:grey,10,3.8,17);
          for(let j=0;j<12;j++){
            const covert=part(shoulder,-10+j*.53,-.2,s*(3+j*1.96),macaw?(j<5?red:gold):(j%2?white:0xd9dee1),10,1.4,2.3);
            covert.rotation.y=s*.18;
          }
          part(shoulder,-1,1.7,s*12,macaw?red:grey,7,2.6,14);
          for(let j=0;j<11;j++){
            const len=17-.42*j;
            const primary=part(outer,-2-j*1.51,0,s*(len-2-j*.59),macaw?(j%2?0x0d4892:blue):(j<5?ink:0xd5dce2),2.12,1.04,len);
            primary.rotation.y=-s*(.22+.045*j);
          }
          part(outer,-6,1,s*5,macaw?gold:grey,7.8,2.4,12).rotation.y=-s*.39;
          wings.push({s,shoulder,outer});
        }
        const render=i=>{
          renderer.render(scene,camera);
          ctx.drawImage(renderer.domElement,i%8*160,Math.floor(i/8)*160,160,160);
        };
        for(let i=0;i<24;i++){
          const angle=i*Math.PI/12;
          body.position.y=-Math.sin(angle)*3;
          body.rotation.z=.045*Math.cos(angle);
          for(const {s,shoulder,outer} of wings){
            shoulder.rotation.x=-s*Math.sin(angle)*.86;
            outer.rotation.x=-s*(.49*Math.sin(angle-.85)-.13);
            outer.rotation.y=-s*.22*(1+Math.cos(angle));
          }
          render((macaw?24:0)+i);
        }
        if(macaw){
          for(const w of wings)w.shoulder.visible=false;
          body.rotation.z=.87;
          body.position.set(0,0,0);
          for(const s of [-1,1]){
            part(body,-4,1,s*5.7,blue,16,6.6,3.2);
            part(body,0,2,s*6,gold,10,6,3.8);
            part(body,4,2,s*6,red,9,6.2,4.2);
          }
          for(let i=0;i<8;i++){
            head.rotation.z=-.65+Math.sin(i*Math.PI/4)*.22;
            head.rotation.y=.4*Math.cos(i*Math.PI/4);
            render(48+i);
          }
        }
        scene.remove(body);
      }
      return canvas.toDataURL('image/webp',.97).split(',')[1];
    });
    fs.writeFileSync('public/island/actors/birds.webp',Buffer.from(data,'base64'));
  } finally {await b.close()}
})();
