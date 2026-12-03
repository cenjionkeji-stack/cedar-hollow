export const doorX = .66;
export const doorZ = 2.15;
export const doorWidth = 1.40;
export const floorLevel = .667;
export const start = { x:.66, z:13.20 };

// The player and the follow camera use the same wall and doorway dimensions.
const walls = [
  [-3.72,-3.57,-3.76,2.24], [3.57,3.73,-3.76,2.24],
  [-3.72,3.73,-3.79,-3.61],
  [-3.72,doorX-doorWidth/2,doorZ-.09,doorZ+.09],
  [doorX+doorWidth/2,3.73,doorZ-.09,doorZ+.09]
];
const furniture = [
  [-3.42,-.54,-3.39,-.42], [-.49,.04,-3.15,-2.60],
  [.87,3.26,-1.54,-.48], [1.53,2.57,-.06,.94],
  [-3.10,-2.37,2.68,3.38], [2.51,3.26,2.68,3.38],
  [3.59,4.39,5.51,6.31], [-.46,-.01,3.01,3.46]
];
const inRect = (x,z,box,r=0) => x>box[0]-r && x<box[1]+r && z>box[2]-r && z<box[3]+r;

export function floorAt(x,z,land) {
  if (Math.abs(x)<=4.17 && z>=-4.20 && z<=3.43) return floorLevel;
  if (Math.abs(x-doorX)<=1.41) {
    if (z>3.43 && z<=3.89) return .55;
    if (z>3.89 && z<=4.28) return .42;
    if (z>4.28 && z<=4.69) return .29;
  }
  return land(x,z);
}

export function positionOpen(x,z,land,trees,doorOpen) {
  const r=.23;
  if(Math.abs(x)>21.8 || z < -23 || z > 24) return false;
  if(walls.some(box=>inRect(x,z,box,r)) || furniture.some(box=>inRect(x,z,box,r))) return false;
  if(!doorOpen && Math.abs(z-doorZ)<.10+r && Math.abs(x-doorX)<doorWidth/2+r) return false;
  if(Math.abs(x-doorX)>1.41-r && Math.abs(floorAt(x,z,land)-land(x,z))>.36 && z>3.08 && z<3.77) return false;
  if(floorAt(x,z,land)<.015) return false;
  return !trees.some(([tx,tz,tr])=>Math.abs(tx-x)<tr+r && Math.abs(tz-z)<tr+r && Math.hypot(tx-x,tz-z)<tr+r);
}

export function cameraOpen(x, y, z, doorOpen) {
  if (walls.some(box=>inRect(x,z,box,.13))) return false;
  if (!doorOpen && Math.abs(z-doorZ)<.21 && Math.abs(x-doorX)<doorWidth/2+.13) return false;
  if (Math.abs(x)<3.7 && z<2.27 && z>-3.77 && y>5.47-Math.abs(x)*.61) return false;
  return true;
}
