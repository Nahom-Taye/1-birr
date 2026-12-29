// Orthographic projection of a reeded cylinder. The top-face texture is drawn
// in the coin's local coordinate system so it rotates with the metal rim.
function coinScene(canvas) {
  let g=canvas.getContext('2d');
  if(!g)return ()=>{};
  const tau=2*Math.PI;
  const grad=(a,b,c,d,colors)=>{
    const paint=g.createLinearGradient(a,b,c,d);
    colors.forEach((v,i)=>paint.addColorStop(i/(colors.length-1),v));
    return paint;
  };
  const lion=new Image(), scales=new Image();
  function coin(x,y,r,tilt,turn,face,roll=-.26,angle=0) {
    const depth=r*3.8/27, s=Math.sin(tilt), height=depth*Math.cos(tilt);
    g.save();g.translate(x,y);g.rotate(turn);
    const project=(angle,z)=>[r*Math.cos(angle),r*s*Math.sin(angle)+z*height];
    const edge=grad(-r,0,r,0,['#414252','#ccd1da','#ffffff','#9699a5','#595a68','#d2d6dc','#ffffff','#686979','#dadde2']);
    for(let i=0;i<80;i++){
      const a=i*Math.PI/80,b=(i+1)*Math.PI/80;
      g.beginPath();g.moveTo(...project(a,0));g.lineTo(...project(b,0));
      g.lineTo(...project(b,1));g.lineTo(...project(a,1));g.closePath();
      g.fillStyle=edge;g.strokeStyle=edge;g.lineWidth=.9;g.stroke();g.fill();
      if(Math.cos(6*(a+angle))<0)continue;
      g.beginPath();g.moveTo(...project(a,.1));g.lineTo(...project(a,.92));
      g.strokeStyle=i%2?'#272a377a':'#ffffff88';g.lineWidth=.72;g.stroke();
    }
    g.scale(1,s);
    function disk(size,paint){
      g.fillStyle=paint;g.beginPath();g.arc(0,0,r*size,0,tau);g.fill();
    }
    disk(1,grad(-r,-r,r,r,['#fff','#a0a2ae','#f8f8fc','#777885']));
    if(face && s>.001){
      disk(.62,'#e5b752');
      if(face.naturalWidth){
        g.save();
        g.beginPath();g.arc(0,0,r*.987,0,tau);g.clip();
        g.rotate(roll);
        g.filter=face===scales?'brightness(1.65) saturate(1.45)':'none';
        g.drawImage(face,-r*1.015,-r*1.015,r*2.03,r*2.03);
        g.restore();
        const x=r*Math.sin(angle)*1.35;
        disk(.985,grad(x-r*.6,0,x+r*.6,r*.24,['#ffffff00','#fffcec38','#ffffff00']));
      }
    }
    g.restore();
  }
  const context=g, layer=document.createElement('canvas');
  layer.width=canvas.width;
  layer.height=canvas.height;
  let count=-1, phase=0, turn=0, target=0;
  function background(){
    g=layer.getContext('2d');
    g.setTransform(2.4,0,0,2.4,0,0);g.clearRect(0,0,400,225);
    const shadow=(x,y,w)=>{
      g.save();g.translate(x,y);g.scale(w,w*.16);
      const shade=g.createRadialGradient(0,0,0,0,0,1);
      shade.addColorStop(0,'#2c0c627a');shade.addColorStop(1,'#49208b00');
      g.fillStyle=shade;g.fillRect(-1,-1,2,2);g.restore();
    };
    shadow(192,185,155);
    for(let i=0;i<count;i++)coin(171+Math.sin(i*4)*2,148-8.6*i,68,.45,0,i===count-1?lion:null);
    shadow(254,193,78);
    for(const [x,y,r] of [[80,80,10],[103,53,5],[312,40,8],[333,139,6]]){
      g.fillStyle='#fffbe5';g.beginPath();g.moveTo(x,y-r);
      for(let i=0;i<4;i++)g.quadraticCurveTo(x,y,x+r*Math.cos(i*Math.PI/2),y+r*Math.sin(i*Math.PI/2));
      g.fill();
    }
    g=context;
  }
  function draw(){
    g.resetTransform();
    g.clearRect(0,0,canvas.width,canvas.height);
    g.drawImage(layer,0,0);
    g.scale(2.4,2.4);
    // Rotate about a slightly inclined vertical axis. Switch faces when the rim passes the viewer.
    const yaw=phase-.30*Math.sin(2*phase)+turn;
    const side=Math.sign(Math.sin(yaw))||1;
    const axis=side*Math.PI/2+.16;
    const halfDepth=68*3.8/27*Math.abs(Math.sin(yaw))/2;
    const lift=5*Math.sin(phase*2);
    coin(250+halfDepth*Math.sin(axis),116-lift-halfDepth*Math.cos(axis),
         68,Math.asin(Math.abs(Math.cos(yaw))),axis,Math.cos(yaw)>=0?lion:scales,.12-axis,yaw);
  }
  let frame=0,last=0,visible=true;
  function tick(now){
    if(now-last>=1000/30){
      if(last) phase=(phase+Math.min(now-last,80)*tau/8500)%tau;
      last=now;
      turn+=(target-turn)*.16;
      draw();
    }
    frame=requestAnimationFrame(tick);
  }
  function sync(){
    cancelAnimationFrame(frame);
    last=0;
    if(visible && !document.hidden) frame=requestAnimationFrame(tick);
  }
  canvas.onpointermove=e=>{target=(e.offsetX/canvas.clientWidth-.5)*.9};
  canvas.onpointerleave=()=>{target=0};
  lion.onload=scales.onload=()=>{background();draw()};
  lion.src='lion.png';
  scales.src='scales.png';
  sync();
  document.addEventListener('visibilitychange',sync);
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting; sync()}).observe(canvas);
  return (income,spent)=>{
    const next=income?Math.round(9*Math.max(0,1-spent/income)):0;
    if(next!==count){ count=next; background(); draw(); }
  };
}
