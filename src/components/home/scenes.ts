// Both 3D scenes load through this one module so three.js, react-three-fiber and drei ship in a single chunk.
// (Separate dynamic imports made Turbopack bundle the 3D stack twice.)
export { default as HeroScene } from './HeroScene'
export { default as FixesScene } from './FixesScene'
