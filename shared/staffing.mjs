import {allLocations} from './layout.mjs';
import {workplaceFor} from './life.mjs';

export const STAFF_TITLES={
  home:{manager:'公寓管家',employee:'住户'},
  house:{manager:'屋主',employee:'住户'},
  food:{manager:'街角创业负责人',employee:'入驻成员'},
  cafe:{manager:'街角创业负责人',employee:'入驻成员'},
  culture:{manager:'纸页创业负责人',employee:'入驻成员'},
  bookstore:{manager:'纸页创业负责人',employee:'入驻成员'},
  fitness:{manager:'铁树创业负责人',employee:'入驻成员'},
  gym:{manager:'铁树创业负责人',employee:'入驻成员'},
  shop:{manager:'叮当创业负责人',employee:'入驻成员'},
  store:{manager:'叮当创业负责人',employee:'入驻成员'},
  outdoor:{manager:'公园园长',employee:'园丁'},
  park:{manager:'公园园长',employee:'园丁'},
  dock:{manager:'码头负责人',employee:'码头工'},
  social:{manager:'广场负责人',employee:'志愿者'},
  plaza:{manager:'广场负责人',employee:'志愿者'},
  library:{manager:'图书馆馆长',employee:'馆员'},
  workshop:{manager:'工坊主理人',employee:'工匠'},
  studio:{manager:'工作室主理人',employee:'创作者'},
  garden:{manager:'花园园长',employee:'园丁'}
};
const titleFor=kind=>STAFF_TITLES[kind]||{manager:'负责人',employee:'员工'};

export function staffingLocations(world){
  return allLocations(world).filter(l=>l.kind!=='plot'&&!l.virtual&&l.id!=='player')
    .filter(l=>{
      const b=(world.buildings||[]).find(x=>(x.plotId||x.id)===l.id);
      return !b||b.built!==false;
    });
}

export function ensureStaffing(world){
  world.staffing??={};
  const adults=(world.residents||[]).filter(r=>!r.isChild);
  const locs=staffingLocations(world);
  const validIds=new Set(adults.map(a=>a.id));
  for(const loc of locs){
    const titles=titleFor(loc.kind);
    const old=world.staffing[loc.id]||{};
    const building=(world.buildings||[]).find(b=>(b.plotId||b.id)===loc.id);
    const matching=adults.filter(r=>workplaceFor(r.job||r.identity).place===loc.id);
    const preferred=building?.builderId||building?.ownerId;
    const idx=locs.findIndex(l=>l.id===loc.id);
    let managerId=validIds.has(old.managerId)?old.managerId:null;
    if(!managerId)managerId=matching[0]?.id||(adults.find(a=>a.id===preferred)?.id)||adults[idx%Math.max(1,adults.length)]?.id||null;
    let employeeIds=(Array.isArray(old.employeeIds)?old.employeeIds:[]).filter(id=>validIds.has(id)&&id!==managerId);
    if(!employeeIds.length){
      const candidates=matching.map(r=>r.id).filter(id=>id!==managerId);
      if(candidates.length)employeeIds=[candidates[0]];
      else if(adults.length>1){
        const next=adults.find(a=>a.id!==managerId&&a.id===adults[(idx+1)%adults.length]?.id)||adults.find(a=>a.id!==managerId);
        if(next)employeeIds=[next.id];
      }
    }
    world.staffing[loc.id]={
      locationId:loc.id,kind:loc.kind,managerId,managerTitle:titles.manager,
      employeeIds:[...new Set(employeeIds)],employeeTitle:titles.employee,updatedAt:old.updatedAt||Date.now()
    };
  }
  // Drop stale locations.
  for(const id of Object.keys(world.staffing))if(!locs.some(l=>l.id===id))delete world.staffing[id];
  return world.staffing;
}

export function staffingList(world){
  const map=world.staffing||{};
  return staffingLocations(world).map(loc=>{
    const s=map[loc.id]||{};
    const manager=(world.residents||[]).find(r=>r.id===s.managerId);
    const employees=(s.employeeIds||[]).map(id=>(world.residents||[]).find(r=>r.id===id)).filter(Boolean);
    const titles=titleFor(loc.kind);
    return {
      locationId:loc.id,locationName:loc.name,kind:loc.kind,
      managerId:s.managerId||null,managerName:manager?.name||'',managerTitle:s.managerTitle||titles.manager,
      employeeIds:s.employeeIds||[],employees:employees.map(e=>({id:e.id,name:e.name})),employeeTitle:s.employeeTitle||titles.employee
    };
  });
}

export function residentRoles(world,residentId){
  return staffingList(world).flatMap(s=>{
    const out=[];
    if(s.managerId===residentId)out.push({locationId:s.locationId,locationName:s.locationName,role:'manager',title:s.managerTitle});
    if((s.employeeIds||[]).includes(residentId))out.push({locationId:s.locationId,locationName:s.locationName,role:'employee',title:s.employeeTitle});
    return out;
  });
}

export function setStaffing(world,locationId,managerId,employeeIds=[]){
  const loc=staffingLocations(world).find(l=>l.id===locationId);
  if(!loc)throw new Error('这栋建筑不存在或尚未建成');
  const adults=(world.residents||[]).filter(r=>!r.isChild);
  const has=id=>adults.some(a=>a.id===id);
  const manager=has(managerId)?managerId:null;
  const employees=[...new Set((Array.isArray(employeeIds)?employeeIds:[]).filter(id=>has(id)&&id!==manager))];
  if(!manager)throw new Error('请选择一位负责人');
  const titles=titleFor(loc.kind);
  world.staffing??={};
  world.staffing[loc.id]={locationId:loc.id,kind:loc.kind,managerId:manager,managerTitle:titles.manager,employeeIds:employees,employeeTitle:titles.employee,updatedAt:Date.now()};
  return staffingList(world).find(s=>s.locationId===loc.id);
}
