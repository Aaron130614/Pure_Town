// Dynamic map buildings: small pixel-art facades drawn from the building kind.
// Coordinates use a 160×120 viewBox; the map overlay anchors the bottom centre.
const KINDS={
  house:{roof:'#c25b3f',roofDark:'#9a442e',wall:'#f2e0bb',wallDark:'#d8c29a',accent:'#4e7f58',style:'house'},
  clinic:{roof:'#e9e2cf',roofDark:'#b8b09d',wall:'#f7f2e6',wallDark:'#d9d0bb',accent:'#c64b3f',style:'clinic'},
  school:{roof:'#4e8060',roofDark:'#365c44',wall:'#b4674b',wallDark:'#93503b',accent:'#e8c27a',style:'school'},
  townhall:{roof:'#526b7d',roofDark:'#3d5261',wall:'#f2e0bb',wallDark:'#d6bf92',accent:'#c25b3f',style:'townhall'},
  library:{roof:'#b4674b',roofDark:'#8e4d39',wall:'#f2e0bb',wallDark:'#d6bf92',accent:'#3f7b78',style:'library'},
  cafe:{roof:'#4e8060',roofDark:'#365c44',wall:'#f2e0bb',wallDark:'#d6bf92',accent:'#db7259',style:'cafe'},
  store:{roof:'#3f7b78',roofDark:'#2e5a58',wall:'#f2e0bb',wallDark:'#d6bf92',accent:'#e8c167',style:'store'},
  workshop:{roof:'#8a6a4d',roofDark:'#644b36',wall:'#b9824e',wallDark:'#8a5b36',accent:'#c9d1cf',style:'workshop'},
  studio:{roof:'#9a80b5',roofDark:'#755c93',wall:'#f2e0bb',wallDark:'#d6bf92',accent:'#6b9fbe',style:'studio'},
  garden:{roof:'#4e8060',roofDark:'#365c44',wall:'#f2e0bb',wallDark:'#d6bf92',accent:'#f39aa6',style:'garden'}
};

export function buildingSvg(kind,{name=''}={}){
  const k=KINDS[kind]||KINDS.house;
  const o=[];
  const r=(x,y,w,h,fill,extra='')=>o.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"${extra}/>`);
  const outline='#2d2530';
  // ground shadow
  r(22,113,116,6,'#00000024');
  const house=()=>{
    // walls + outline
    r(34,60,92,55,outline);r(37,63,86,49,k.wall);r(37,106,86,6,k.wallDark);
    // roof
    for(let i=0;i<7;i++){const inset=i*7;r(24+inset,32+i*4,112-inset*2,5,i%2?k.roofDark:k.roof)}
    r(24,31,112,4,outline);r(88,34,16,26,k.roofDark);r(86,30,20,5,outline);
    // door and windows
    r(68,78,24,34,outline);r(71,81,18,31,'#6f4631');r(71,82,18,2,'#a56d4e');r(84,96,2,2,k.accent);
    r(43,72,18,18,outline);r(46,75,12,12,'#bfe3e4');r(51,75,1,12,'#fff');r(47,80,10,1,'#fff');
    r(101,72,18,18,outline);r(104,75,12,12,'#bfe3e4');r(109,75,1,12,'#fff');r(105,80,10,1,'#fff');
    r(42,91,22,6,'#8a5b36');r(44,87,4,4,'#5e9c49');r(48,86,4,5,'#7cb25a');r(52,87,4,4,'#5e9c49');r(46,88,2,2,'#f39aa6');
    r(100,91,22,6,'#8a5b36');r(102,87,4,4,'#5e9c49');r(106,86,4,5,'#7cb25a');r(110,87,4,4,'#5e9c49');r(104,88,2,2,'#f7cd5f');
    // chimney
    r(112,25,10,23,outline);r(114,27,6,20,'#b9824e');r(114,25,6,3,'#8a5b36');
  };
  const special=()=>{
    if(k.style==='clinic'){
      r(30,68,100,47,outline);r(33,71,94,41,k.wall);r(33,106,94,5,k.wallDark);
      r(29,62,102,12,k.accent);r(29,62,102,2,outline);r(63,66,34,4,'#fff8ea');
      r(76,82,8,24,k.accent);r(68,90,24,8,k.accent);r(71,68,18,6,'#fff8ea');
      r(44,82,18,16,outline);r(47,85,12,12,'#bfe3e4');r(52,85,1,12,'#fff');r(48,90,10,1,'#fff');
      r(100,82,18,16,outline);r(103,85,12,12,'#bfe3e4');r(108,85,1,12,'#fff');r(104,90,10,1,'#fff');
      r(80,88,18,27,outline);r(83,91,12,24,'#4e8060');r(88,100,2,2,'#e8c27a');
    }else if(k.style==='school'){
      r(30,62,100,54,outline);r(33,65,94,48,k.wall);r(30,62,100,6,k.roof);r(30,62,100,2,outline);
      for(let i=0;i<5;i++){r(36+i*19,78,14,14,outline);r(39+i*19,81,8,8,'#bfe3e4');r(39+i*19,84,8,1,'#fff')}
      r(68,94,24,22,outline);r(71,97,18,19,'#6f4631');r(84,105,2,2,k.accent);
      r(76,40,8,22,'#8a5b36');r(76,38,8,4,k.roofDark);r(102,30,2,20,outline);r(102,30,14,8,k.accent);r(102,30,14,1,outline);
      r(30,108,100,5,k.roofDark);
    }else if(k.style==='townhall'){
      r(30,58,100,59,outline);r(33,61,94,53,k.wall);r(33,106,94,8,k.wallDark);
      for(let i=0;i<4;i++){r(38+i*25,72,7,38,k.wallDark);r(40+i*25,73,3,36,'#fbf0d6')}
      r(40,65,80,8,k.wallDark);r(64,48,2,18,outline);r(66,48,24,13,k.accent);r(66,48,24,2,outline);r(74,52,8,6,'#fff8ea');
      r(78,68,8,8,outline);r(80,70,4,4,'#fff8ea');
      for(let i=0;i<6;i++){r(26+i*8,55-i*4,108-i*16,5,i%2?k.roofDark:k.roof)}
      r(26,34,108,4,outline);
      r(44,92,18,20,outline);r(47,95,12,17,'#6f4631');r(86,92,18,20,outline);r(89,95,12,17,'#4e8060');
      r(112,38,12,20,'#b9824e');r(110,35,16,5,'#8a5b36');
    }else if(k.style==='library'){
      r(32,62,98,56,outline);r(35,65,92,50,k.wall);r(32,62,98,7,k.roof);
      r(67,68,26,46,outline);r(70,71,20,40,'#4e8060');r(78,72,4,38,k.accent);r(76,76,8,8,'#f7cd5f');r(77,77,6,6,'#bfe3e4');
      r(42,78,18,16,outline);r(45,81,12,10,'#bfe3e4');r(103,78,18,16,outline);r(106,81,12,10,'#bfe3e4');
      r(107,94,8,8,'#b4674b');r(104,96,4,8,'#3f7b78');r(110,95,4,8,'#e8c27a');
      for(let i=0;i<6;i++){r(26+i*8,43-i*4,108-i*16,5,i%2?k.roofDark:k.roof)}
      r(26,29,108,4,outline);
    }else if(k.style==='cafe'){
      r(32,64,98,52,outline);r(35,67,92,46,k.wall);r(32,64,98,5,k.roof);
      for(let i=0;i<9;i++)r(35+i*10,68,10,9,i%2?k.accent:'#fff8ea');
      r(35,68,92,2,outline);r(35,68,92,9,'#00000018');
      r(44,86,26,24,outline);r(47,89,20,21,'#6f4631');r(61,97,2,2,k.accent);
      r(86,84,26,22,outline);r(89,87,20,16,'#bfe3e4');r(97,89,6,8,'#fff8ea');r(99,91,2,4,'#b9824e');
      r(52,58,58,6,k.roofDark);r(72,50,18,8,k.roofDark);
    }else if(k.style==='store'){
      r(28,64,104,53,outline);r(31,67,98,47,k.wall);
      for(let i=0;i<8;i++)r(31+i*13,64,13,10,i%2?k.accent:'#fff8ea');
      r(31,64,98,2,outline);
      r(43,82,28,22,outline);r(46,85,22,18,'#bfe3e4');r(48,87,18,14,'#d9f0ef');r(56,87,2,14,'#fff');
      r(86,86,26,30,outline);r(89,89,20,27,'#6f4631');r(102,99,2,2,k.accent);
      r(42,110,58,6,k.roofDark);
    }else if(k.style==='workshop'){
      r(30,64,100,51,outline);r(33,67,94,45,k.wall);r(30,64,100,7,k.roofDark);
      r(44,80,28,32,outline);r(47,83,22,28,'#6f4631');
      for(let i=0;i<4;i++)r(47+i*6,83,2,28,k.wallDark);
      r(86,80,28,20,outline);r(89,83,22,14,'#bfe3e4');r(97,85,6,8,'#8a5b36');
      r(112,38,14,24,k.roofDark);r(110,35,18,5,outline);
      // hanging tools
      r(86,105,6,9,'#8a5b36');r(98,103,5,10,'#c9d1cf');r(104,108,16,4,'#8a5b36');
    }else if(k.style==='studio'){
      r(30,62,100,53,outline);r(33,65,94,47,k.wall);
      for(let i=0;i<6;i++){r(26+i*8,47-i*4,108-i*16,5,i%2?k.roofDark:k.roof)}
      r(26,33,108,4,outline);
      r(42,78,46,28,outline);r(45,81,40,22,'#bfe3e4');r(52,82,2,20,'#fff');r(64,82,2,20,'#fff');r(47,92,34,1,'#fff');
      r(104,80,16,30,outline);r(107,83,10,27,'#bfe3e4');r(111,86,2,20,'#fff');
      r(68,108,20,4,k.accent);
      r(99,21,14,18,'#f39aa6');r(100,22,12,16,'#f7cd5f');r(103,25,6,10,'#fff8ea');
    }else if(k.style==='garden'){
      // greenhouse / flower garden
      r(36,52,88,61,outline);r(39,55,82,55,'#d7efe2');r(39,55,82,5,k.roofDark);
      for(let i=0;i<5;i++){r(39+i*20,55,2,55,k.roofDark)}
      r(66,55,2,55,k.roofDark);r(39,80,82,2,k.roofDark);
      for(let i=0;i<6;i++){r(44+i*13,96,8,14,'#5e9c49');r(46+i*13,92,4,5,i%2?'#f39aa6':'#f7cd5f')}
      r(76,89,20,23,outline);r(79,92,14,20,'#4e8060');r(86,101,2,3,k.accent);
      r(34,112,92,5,'#b9824e');r(34,108,4,8,'#8a5b36');r(122,108,4,8,'#8a5b36');
    }else{
      // generic shopfront
      r(32,64,98,51,outline);r(35,67,92,45,k.wall);
      r(32,64,98,6,k.roof);r(32,64,98,2,outline);
      r(42,80,28,24,outline);r(45,83,22,20,'#bfe3e4');r(56,83,2,20,'#fff');
      r(88,86,26,28,outline);r(91,89,20,25,'#6f4631');r(104,100,2,2,k.accent);
      r(36,108,90,5,k.roofDark);
    }
  };
  // Most buildings share a cottage silhouette; special kinds draw their own front.
  if(k.style==='house')house();
  else{
    // A common pitched roof sits over special fronts unless the kind already draws one.
    if(!['clinic','townhall','library','studio'].includes(k.style)){
      for(let i=0;i<6;i++){const inset=i*7;r(26+inset,34+i*5,108-inset*2,6,i%2?k.roofDark:k.roof)}
      r(26,34,108,4,outline);
    }
    special();
  }
  return `<svg class="dynBuildingSvg" viewBox="0 0 160 120" width="160" height="120" shape-rendering="crispEdges" aria-label="${String(name||'').replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;')}" role="img">${o.join('')}</svg>`;
}
