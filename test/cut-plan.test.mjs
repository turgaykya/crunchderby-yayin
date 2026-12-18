import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createPlan,planRound,stateAt} from '../src/cut-plan.mjs';
const plan=createPlan();
test('Four independent rounds, no missing frames or premature counts',()=>{
  assert.deepEqual(plan.map(r=>r.goal),[50,100,1000,10000]);
  assert.equal(plan.flatMap(r=>r.cuts).length,127);
  for(const r of plan){
    assert.equal(stateAt(plan,r.start).count,0);
    assert.ok(r.cuts[0].contact-r.start<=10);
    let count=0, previous=r.start;
    const planes=[new Set(),new Set(),new Set()];
    for(const c of r.cuts){
      assert.ok(previous<c.start&&c.start<=c.contact&&c.contact<c.frame);
      assert.ok(c.ratio>0&&c.ratio<1);
      planes[c.axis].add(c.ratio);
      assert.equal(stateAt(plan,c.frame-1).count,count);
      assert.ok(c.count>count);
      assert.equal(c.count,planes.reduce((n,p)=>n*(1+p.size),1));
      count=c.count;previous=c.frame;
    }
    assert.equal(count,r.goal);
    for(let t=r.kick;t<r.kick+r.length;t++)assert.equal(stateAt(plan,t).count,r.goal);
  }
  for(let t=0;t<633;t++)assert.ok(stateAt(plan,t));
  assert.throws(()=>stateAt(plan,633));
  assert.throws(()=>planRound(0,10,[2,2,2],5));
  assert.throws(()=>planRound(0,60,[5,0,2],12));
});
