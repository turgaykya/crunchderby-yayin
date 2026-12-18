// Frame-accurate slicing of a solid rectangular prism. Other shapes require a separate mesh count.
export function planRound(start, kick, dimensions, length) {
  if (![start,kick,length,...dimensions].every(Number.isSafeInteger) || dimensions.length!==3 ||
      dimensions.some(d=>d<2||d>64) || start<0 || kick<=start || length<2) throw Error('Invalid grid or timing');
  const goal=dimensions.reduce((a,b)=>a*b,1);
  const steps=dimensions.reduce((sum,d)=>sum+d-1,0);
  const span=kick-start-11;
  if (span<steps*2) throw Error('Not enough frames');
  const cuts=[];
  const partitions=[1,1,1];
  let t=start+2;
  // Python's round-to-even convention for the legacy engine.
  const offset=n=>{
    const q=Math.floor(span*n/steps), r=span*n-q*steps;
    return q+Number(r*2>steps || r*2===steps&&q%2===1);
  };
  for(let axis=0;axis<3;axis++){
    if(axis)t+=3;
    for(let i=1;i<dimensions[axis];i++){
      const dt=offset(cuts.length+1)-offset(cuts.length);
      const ratio=axis===0?1-i/dimensions[axis]:i/dimensions[axis];
      partitions[axis]++;
      cuts.push({axis,ratio,start:t,contact:t+Number(dt>=3),frame:t+dt-1,
        count:partitions[0]*partitions[1]*partitions[2]});
      t+=dt;
    }
  }
  return {start,kick,dimensions,length,goal,cuts};
}
export function createPlan(){
  return [[0,60,[5,5,2],56],[116,175,[10,5,2],56],[231,338,[20,10,5],63],[401,558,[40,25,10],75]].map(a=>planRound(...a));
}
export function stateAt(plan, frame){
  const round=plan.find(r=>r.start<=frame&&frame<r.kick+r.length);
  if(!Number.isInteger(frame)||!round)throw Error('Frame outside plan');
  const completed=round.cuts.filter(c=>c.frame<=frame);
  return {round,count:completed.at(-1)?.count||0,completed,elapsed:frame-round.kick};
}
