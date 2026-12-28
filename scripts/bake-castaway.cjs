// Offline only. Pass the paths to Three r170 three.module.min.js and Playwright.
// node scripts/bake-castaway.cjs path/to/three.module.min.js path/to/playwright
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
      renderer.setSize(320,480);
      const canvas = document.createElement('canvas');
      canvas.width=28*112; canvas.height=20*168;
      const ctx=canvas.getContext('2d');
      ctx.imageSmoothingQuality='high';
      const scene=new T.Scene();
      const camera=new T.OrthographicCamera(-80,80,201,-39,1,1000);
      camera.position.set(0,250,475);
      camera.lookAt(0,0,0);
      scene.add(new T.HemisphereLight(0xfffaff,0xe6b28a,1.52));
      for(const [color,power,x,y,z] of [[0xffeed1,3.15,-3,6,3],[0xffde9d,3.5,2,3,-4],[0xbddfff,.62,3,1,1]]){
        const light=new T.DirectionalLight(color,power);
        light.position.set(x,y,z); scene.add(light);
      }
      const {sin,cos,PI}=Math;
      const fabric = color=>new T.MeshStandardMaterial({color,roughness:.89,side:T.DoubleSide});
      const shirt=fabric(0x485c56),seam=fabric(0x2d3b34), tan=fabric(0x846648), cuff=fabric(0xa38862);
      const skin=fabric(0xb87550),leather=fabric(0x503122),hair=fabric(0x39251d),metal=fabric(0xc69b53);
      const ball=new T.SphereGeometry(1,14,10);
      function add(parent,x,y,z,geo,mat){
        const o=geo ? new T.Mesh(geo,mat) : new T.Group();
        o.position.set(x,y,z); parent.add(o);return o;
      }
      function oval(p,m,x,y,z,a,b,c){
        const o=add(p,x,y,z,ball,m);o.scale.set(a,b,c);return o;
      }
      // Tailor cross sections around the joint, adding little wrinkles and hems.
      function cloth(p,m,rows){
        const verts=[],faces=[];
        rows.forEach(([y,w,d,z=0],i)=>{
          for(let j=0;j<20;j++){
            const t=j*PI/10,r=1+.026*cos(t*7+i)+.022*sin(t*4-i);
            verts.push(w*r*sin(t),y+.63*cos(3*t+i),d*r*cos(t)+z);
            const a=i*20+j,b=i*20+(j+1)%20;
            if(i)faces.push(a-20,b-20,a,a,b-20,b);
          }
        });
        const geo=new T.BufferGeometry();
        geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));
        geo.setIndex(faces);geo.computeVertexNormals();add(p,0,0,0,geo,m);
      }
      const root=add(scene,0,0,0),body=add(root,0,0,0);
      oval(root,tan,0,0,0,17,13,12);
      cloth(body,shirt,[[1,16,12],[5,18,13],[9,16,11],[12,17,12],[22,16,11],[34,20,13,1],[43,22,12,1],[48,20,10],[52,8,7],[51,0,0]]);
      // Sun-faded neckline, rolled hems and cross-body satchel.
      oval(body,leather,0,2,0,18,4,13);
      for(const sign of [-1,1]){
        const curve=new T.CatmullRomCurve3([
          new T.Vector3(-15,4,sign*8),new T.Vector3(-5,19,sign*12),
          new T.Vector3(5,35,sign*13+1),new T.Vector3(14,48,sign*8),
          new T.Vector3(14,51,0)
        ]);
        add(body,0,0,0,new T.TubeGeometry(curve,20,1.52,6,false),leather);
      }
      oval(body,metal,4,34,14,2.4,2.7,1);
      oval(body,leather,-13,1,-9,7.2,8,6);
      oval(body,tan,-13,4,-10,7.6,4.4,6);
      oval(body,metal,-13,2,-16,1.3,1.3,1);
      oval(body,metal,0,2,13,3,2,1);
      oval(body,leather,-16,0,5,5,7,6);
      oval(body,skin,0,54,1,6.6,10,7);
      oval(body,seam,0,51,2,10,2,9);
      const head=add(body,0,55,2);
      oval(head,skin,0,11,1,9.7,13,10);
      oval(head,leather,0,5,3,9,7.3,9);
      oval(head,skin,0,10,4,9,7,7.4);
      oval(head,skin,0,9,11,1.9,3,2);
      oval(head,hair,0,16,-2,11,12,11);
      for(let j=0;j<54;j++){
        const a=j*2.4;
        oval(head,j%3?hair:leather,9*sin(a),17-4*cos(a+PI)+3*sin(7*a),9*cos(a)-1,3.1,4.9,3.4).rotation.z=cos(j)*.8;
      }
      const limbs=[];
      for(const s of [-1,1]){
        oval(head,skin,s*9.5,10,0,1.7,3,2);
        oval(head,hair,s*4,12,10,2.4,1,1);
        const arm=add(body,s*20,42,0),elbow=add(arm,0,-29,0);
        oval(arm,skin,0,-16,0,5.4,18,5.6);
        oval(arm,shirt,0,-3,0,8.2,10.4,9);
        cloth(arm,shirt,[[-17,7.4,8],[-15,8.2,8.3],[-13,7.4,8],[-9,8,8.6],[0,8,8.4]]);
        oval(elbow,skin,0,-11,0,4.6,15,4.7);
        oval(elbow,skin,0,-28,1,3.7,7,4.8);
        oval(elbow,skin,-s*2,-26,5,2,4,2);
        if(s<0)oval(elbow,leather,0,-21,0,4.4,2.3,4.6);
        const thigh=add(root,s*9,0,0),shin=add(thigh,0,-44,0),foot=add(shin,0,-43,0);
        cloth(thigh,tan,[[-46,7,7],[-40,7,8],[-36,8,8],[-32,7.8,8.3],[-21,9,10],[-5,9.7,11],[1,8.6,10]]);
        oval(thigh,tan,s*7,-22,0,3.5,9,8);
        oval(thigh,cuff,s*8,-16,0,3,2,8);
        oval(shin,tan,0,0,0,7.5,8,8);
        oval(shin,skin,0,-23,-1,5.2,23,5.5);
        cloth(shin,tan,[[-23,7,7],[-18,8,8,-1],[-12,8.5,9,-1],[-6,7,7],[-3,8,8],[0,7,7]]);
        cloth(shin,cuff,[[-24,7,7],[-22,8,8],[-19,7.5,8]]);
        oval(foot,skin,0,0,0,4.4,6,6);
        oval(foot,skin,0,-3,6,5.1,4,11);
        limbs.push({s,arm,elbow,thigh,shin,foot});
      }
      function pose(p,mode,weight=1){
        const run=mode===1,walking=mode<2,work=mode===3, a=2*PI*p;
        const bend=work ? .5-.5*cos(a) : 0;
        root.position.set(walking?2*sin(a)*weight:0,walking?91-weight*(2+(run?5:3)*cos(2*a)):91-19*bend,0);
        body.rotation.set((run?.24:.075)+bend*.94,walking?.17*sin(a)*weight:0,walking?.045*sin(a)*weight:0);
        head.rotation.x=-body.rotation.x*.52;
        head.rotation.y=-body.rotation.y*.7;
        for(const {s,arm,elbow,thigh,shin,foot} of limbs){
          const t=(p+(s<0?.5:0))%1, contact=run?.37:.55;
          const u=Math.max(0,(t-contact)/(1-contact));
          // The ankle tracks the ground during stance. Solve hip and knee together.
          const stride=run?183:141;
          const z=walking?stride*(contact/2-t+u*u*(3-2*u))*weight+s*5*(1-weight):s*5;
          const h=root.position.y-7-(walking?(run?37:16)*weight*sin(PI*u)**2:0);
          const d=Math.min(86.98,Math.hypot(z,h));
          thigh.rotation.x=-Math.atan2(z,h)-Math.acos((d*d+87)/(88*d));
          shin.rotation.x=PI-Math.acos((44*44+43*43-d*d)/(2*44*43));
          foot.rotation.x=-thigh.rotation.x-shin.rotation.x+weight*(run?1:.64)*sin(PI*u)**2;
          arm.rotation.z=s*(.11+.03*sin(a));
          arm.rotation.x=walking?(run?.88:.54)*cos(2*PI*t)+(run?.6:.19):.14-bend*.38;
          elbow.rotation.x=walking?(run?-1.35:-.42)+.14*sin(2*PI*t):-.31-bend*.32;
          if(weight<1){
            arm.rotation.x=.14+(arm.rotation.x-.14)*weight;
            elbow.rotation.x=-.31+(elbow.rotation.x+.31)*weight;
          }
        }
      }
      for(let row=0;row<5;row++){
        root.rotation.y=row*PI/4;
        for(let i=0;i<112;i++){
          const mode=i<24?0:i<48?1:i===48?2:3;
          if(i>=64) pose((i-64)%12/12,0,(1+Math.floor((i-64)/12))/5);
          else pose(mode===3?(i-49)/14:(i%24)/24,mode);
          renderer.render(scene,camera);
          ctx.drawImage(renderer.domElement,i%28*112,(row*4+Math.floor(i/28))*168,112,168);
        }
      }
      return canvas.toDataURL('image/webp',.97).split(',')[1];
    });
    fs.writeFileSync('public/island/actors/castaway.webp',Buffer.from(data,'base64'));
  } finally {await b.close()}
})();
