export const T = (typeof window !== 'undefined' && window.THREE)
  ? window.THREE
  : new Proxy({}, { get: (_, prop) => window.THREE?.[prop] });
export const V3 = (x, y, z) => new T.Vector3(x, y, z);
export const Grp = () => new T.Group();
export const Msh = (g, m) => new T.Mesh(g, m);
export const Col = (c) => new T.Color(c);
export const SMat = (opt) => new T.ShaderMaterial(opt);
export const BMat = (opt) => new T.MeshBasicMaterial(opt);
export const PGeo = (w, h, sw, sh) => new T.PlaneGeometry(w, h, sw, sh);
export const BGeo = (w, h, d) => new T.BoxGeometry(w, h, d);
export const CGeo = (rt, rb, h, s) => new T.CylinderGeometry(rt, rb, h, s);
export const SGeo = (r, ws, hs) => new T.SphereGeometry(r, ws, hs);
export const ConeGeo = (r, h, s) => new T.ConeGeometry(r, h, s);

if (typeof window !== 'undefined') {
  window.V3 = V3;
  window.Grp = Grp;
  window.Msh = Msh;
  window.Col = Col;
  window.SMat = SMat;
  window.BMat = BMat;
}
