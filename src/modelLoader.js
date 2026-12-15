import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as skeletonClone } from 'three/addons/utils/SkeletonUtils.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export const CUSTOM_MODEL_CONFIG = {
  manifestUrl: './models/manifest.json',
  fallbackUrls: ['./models/01_yokozuna.glb', './models/chibi-sumo.glb'],
  targetHeight: 2.68,
  rotationYOffset: 0,
  outlineColor: 0x3b241a,
  outlineWidth: 0.0115
};

/**
 * Computes averaged smooth vertex normals per unique spatial position so inverted-hull
 * outlines stay 100% watertight and crack-free even on flat-shaded low-poly faceted meshes!
 */
function ensureSmoothOutlineNormals(geometry) {
  if (!geometry || geometry.attributes.aOutlineNormal) return;
  const pos = geometry.attributes.position;
  const norm = geometry.attributes.normal;
  if (!pos || !norm) return;

  const accum = new Map();
  const keys = new Array(pos.count);

  for (let i = 0; i < pos.count; i++) {
    const k = `${Math.round(pos.getX(i) * 2000)}_${Math.round(pos.getY(i) * 2000)}_${Math.round(pos.getZ(i) * 2000)}`;
    keys[i] = k;
    let v = accum.get(k);
    if (!v) {
      v = [0, 0, 0];
      accum.set(k, v);
    }
    v[0] += norm.getX(i);
    v[1] += norm.getY(i);
    v[2] += norm.getZ(i);
  }

  const outArr = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const v = accum.get(keys[i]);
    const len = Math.hypot(v[0], v[1], v[2]) || 1;
    outArr[i * 3] = v[0] / len;
    outArr[i * 3 + 1] = v[1] / len;
    outArr[i * 3 + 2] = v[2] / len;
  }

  geometry.setAttribute('aOutlineNormal', new THREE.BufferAttribute(outArr, 3));
}

function createStylizedOutlineMaterial(width = CUSTOM_MODEL_CONFIG.outlineWidth, colorHex = CUSTOM_MODEL_CONFIG.outlineColor) {
  const mat = new THREE.MeshBasicMaterial({
    color: colorHex,
    side: THREE.BackSide
  });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uOutlineWidth = { value: width };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec3 aOutlineNormal;
        uniform float uOutlineWidth;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        transformed += aOutlineNormal * uOutlineWidth;`
      );
  };
  mat.customProgramCacheKey = () => `chibi_outline_${width.toFixed(4)}`;
  return mat;
}

class SumoModelManager {
  constructor() {
    this.models = new Map(); // id -> { id, name, rosterId, portraitUrl, scene, animations, config }
    this.orderedIds = [];
    this.defaultModelId = null;
    this.isLoaded = false;
    this.loadPromise = null;
    this._tintedTextureCache = new Map();
    this._outlineMat = createStylizedOutlineMaterial(CUSTOM_MODEL_CONFIG.outlineWidth, CUSTOM_MODEL_CONFIG.outlineColor);
    this._thinOutlineMat = createStylizedOutlineMaterial(CUSTOM_MODEL_CONFIG.outlineWidth * 0.72, CUSTOM_MODEL_CONFIG.outlineColor);
  }

  hasAnyModel() {
    return this.orderedIds.length > 0;
  }

  getAvailableModelIds() {
    return [...this.orderedIds];
  }

  getModelMetadata(modelId) {
    return this.models.get(modelId) || null;
  }

  // Loads all Unity-exported character .glb files listed in ./models/manifest.json
  async loadCharacterModels(onProgress = null) {
    if (this.loadPromise) return this.loadPromise;

    this.loadPromise = (async () => {
      let entries = [];
      let defaultId = null;

      try {
        const res = await fetch(CUSTOM_MODEL_CONFIG.manifestUrl, { cache: 'no-cache' });
        if (res.ok) {
          const contentType = (res.headers.get('content-type') || '').toLowerCase();
          if (!contentType.includes('text/html')) {
            const manifest = await res.json();
            if (manifest && Array.isArray(manifest.characters)) {
              entries = manifest.characters;
              defaultId = manifest.defaultModelId || null;
            }
          }
        }
      } catch {
        // Optional manifest; fall through to direct probes
      }

      if (entries.length === 0) {
        entries = CUSTOM_MODEL_CONFIG.fallbackUrls.map((url, idx) => ({
          id: idx === 0 ? '01_yokozuna' : 'custom_default',
          name: idx === 0 ? 'Yokozuna' : 'Custom Sumo',
          url,
          targetHeight: CUSTOM_MODEL_CONFIG.targetHeight,
          rotationYOffset: CUSTOM_MODEL_CONFIG.rotationYOffset
        }));
      }

      let finished = 0;
      if (onProgress) onProgress(0, entries.length);
      await Promise.all(entries.map(async (entry) => {
        await this._loadSingleEntry(entry);
        finished += 1;
        if (onProgress) onProgress(finished, entries.length);
      }));

      if (this.orderedIds.length > 0) {
        this.defaultModelId = (defaultId && this.models.has(defaultId))
          ? defaultId
          : this.orderedIds[0];
        this.isLoaded = true;
        return true;
      }

      return false;
    })();

    return this.loadPromise;
  }

  async loadOptionalCustomModel(url = './models/01_yokozuna.glb') {
    const ok = await this._loadSingleEntry({
      id: 'custom_override',
      name: 'Custom Override',
      url,
      targetHeight: CUSTOM_MODEL_CONFIG.targetHeight,
      rotationYOffset: CUSTOM_MODEL_CONFIG.rotationYOffset
    });
    if (ok) {
      this.defaultModelId = 'custom_override';
      this.isLoaded = true;
    }
    return ok;
  }

  async _loadSingleEntry(entry) {
    if (!entry || !entry.url) return false;
    try {
      // Model files are static assets: let the browser/CDN cache them (hashed names aren't
      // used, so revalidate cheaply via ETag rather than forcing a full re-download).
      const res = await fetch(entry.url);
      if (!res.ok) return false;

      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (contentType.includes('text/html')) return false;

      const buffer = await res.arrayBuffer();
      if (buffer.byteLength < 20) return false;

      const view = new DataView(buffer);
      const isGlb = view.getUint32(0, true) === 0x46546c67;
      const isJsonGltf = view.getUint8(0) === 0x7b;
      if (!isGlb && !isJsonGltf) return false;

      const loader = new GLTFLoader();
      loader.setMeshoptDecoder(MeshoptDecoder);
      const basePath = entry.url.substring(0, entry.url.lastIndexOf('/') + 1) || './';
      const gltf = await loader.parseAsync(buffer, basePath);

      if (gltf && gltf.scene) {
        // Precompute watertight smooth outline normals on template geometries once
        gltf.scene.traverse(node => {
          if (node.isMesh && node.geometry) {
            ensureSmoothOutlineNormals(node.geometry);
          }
        });

        const id = entry.id || entry.url;
        this.models.set(id, {
          id,
          name: entry.name || id,
          rosterId: entry.rosterId || null,
          portraitUrl: entry.portraitUrl || null,
          signatureColor: entry.signatureColor || null,
          scene: gltf.scene,
          animations: gltf.animations || [],
          config: {
            targetHeight: entry.targetHeight || CUSTOM_MODEL_CONFIG.targetHeight,
            rotationYOffset: entry.rotationYOffset || 0,
            preserveOriginalColors: Boolean(entry.preserveOriginalColors)
          }
        });
        if (!this.orderedIds.includes(id)) {
          this.orderedIds.push(id);
        }
        return true;
      }
    } catch (err) {
      // A broken or missing character slot must never crash the game: the roster falls back
      // to the default model / procedural fighter.
      console.warn(`[models] Could not load ${entry.url}`, err);
    }
    return false;
  }

  // Exact 1:1 match if fighter's modelId is loaded; otherwise falls back cleanly to default model
  resolveModelEntry(modelId = null) {
    if (!this.hasAnyModel()) return null;
    if (modelId && this.models.has(modelId)) {
      return { entry: this.models.get(modelId), isExactMatch: true };
    }
    return {
      entry: this.models.get(this.defaultModelId || this.orderedIds[0]),
      isExactMatch: false
    };
  }

  createInstance(mawashiHex = 0x70499b, options = {}) {
    const { modelId = null, preserveOriginalMawashi = false } = options;
    const resolved = this.resolveModelEntry(modelId);
    if (!resolved || !resolved.entry) return null;

    const { entry, isExactMatch } = resolved;
    const keepOriginalColors = preserveOriginalMawashi || (isExactMatch && entry.config.preserveOriginalColors);

    const cloned = skeletonClone(entry.scene);
    cloned.rotation.y = entry.config.rotationYOffset || 0;
    cloned.updateMatrixWorld(true);

    // Measure normalized height (using non-outline mesh bounds) and plant soles squarely on y = 0
    const box = new THREE.Box3().setFromObject(cloned);
    const size = new THREE.Vector3();
    box.getSize(size);

    if (size.y > 0.0001) {
      const scale = entry.config.targetHeight / size.y;
      cloned.scale.multiplyScalar(scale);
      cloned.updateMatrixWorld(true);
    }

    const scaledBox = new THREE.Box3().setFromObject(cloned);
    const center = new THREE.Vector3();
    scaledBox.getCenter(center);

    cloned.position.x -= center.x;
    cloned.position.y -= scaledBox.min.y;
    cloned.position.z -= center.z;

    this.applyStylingAndOutlines(cloned, keepOriginalColors ? null : mawashiHex);

    const wrapper = new THREE.Group();
    wrapper.name = `UnityModel_${entry.id}`;
    wrapper.add(cloned);

    // Extract full 12-bone glTF skeleton + rigid attachment pivots + reactive FaceDecal mesh
    const rig = {
      hips: cloned.getObjectByName('Hips') || null,
      spine: cloned.getObjectByName('Spine') || null,
      chest: cloned.getObjectByName('Chest') || null,
      head: cloned.getObjectByName('Head') || null,
      topknot: cloned.getObjectByName('Topknot') || null,
      leftUpperArm: cloned.getObjectByName('LeftUpperArm') || cloned.getObjectByName('LeftArm') || null,
      leftForeArm: cloned.getObjectByName('LeftForeArm') || null,
      leftHand: cloned.getObjectByName('LeftHand') || null,
      rightUpperArm: cloned.getObjectByName('RightUpperArm') || cloned.getObjectByName('RightArm') || null,
      rightForeArm: cloned.getObjectByName('RightForeArm') || null,
      rightHand: cloned.getObjectByName('RightHand') || null,
      leftThigh: cloned.getObjectByName('LeftThigh') || cloned.getObjectByName('LeftLeg') || null,
      leftShin: cloned.getObjectByName('LeftShin') || null,
      rightThigh: cloned.getObjectByName('RightThigh') || cloned.getObjectByName('RightLeg') || null,
      rightShin: cloned.getObjectByName('RightShin') || null,
      apron: cloned.getObjectByName('Apron') || null,
      leftBrow: cloned.getObjectByName('LeftBrow') || null,
      rightBrow: cloned.getObjectByName('RightBrow') || null,
      faceDecal: cloned.getObjectByName('FaceDecal') || null
    };

    return {
      modelId: entry.id,
      isExactMatch,
      portraitUrl: isExactMatch ? entry.portraitUrl : null,
      modelGroup: wrapper,
      animations: entry.animations,
      rig
    };
  }

  applyStylingAndOutlines(rootObj, mawashiHex) {
    const shouldRecolor = mawashiHex !== null && mawashiHex !== undefined;
    const targetColor = shouldRecolor ? new THREE.Color(mawashiHex) : null;
    const outlineTargets = [];
    let namedBeltFound = false;

    rootObj.traverse(node => {
      if (!node.isMesh) return;

      const meshName = (node.name || '').toLowerCase();
      const isFaceDecal = /facedecal|facecanvas/.test(meshName);
      const isGlassLens = /lens|visor|glass/.test(meshName);
      node.castShadow = !isFaceDecal && !isGlassLens;
      node.receiveShadow = !isFaceDecal && !isGlassLens;
      if (isGlassLens) node.renderOrder = 4;

      // Queue stylized warm dark-brown outline for main silhouette parts (skip face decals, brows, tiny white shide, translucent lenses, recessed inner ears)
      const skipOutline = isFaceDecal || isGlassLens || /brow|shide|shine|outline|vent|button|earinner|nostril|glow|visorbacking/.test(meshName);
      if (!skipOutline && node.geometry && node.geometry.attributes.aOutlineNormal) {
        const useThin = /rope|knot|trim|fringe|tie|ear|topknot|stud|chain|necklace|bandage|scouter|strap|tab|tail|clasp|buckle|flap|nose|plate|kunai|scroll|wrap|sash|headband|mask|snout|fang|claw|cord|tuft|horn|mane|tutu|bow|slipper|ribbon|antenna|bezel|nozzle|thruster|ankle|lace|wristband|kneepad|vine|leaf|bead|beard|mustache|sprout|moss|core/.test(meshName);
        outlineTargets.push({ node, useThin });
      }

      if (!node.material) return;

      const mats = Array.isArray(node.material) ? node.material : [node.material];
      const clonedMats = mats.map(m => {
        const matName = (m?.name || '').toLowerCase();

        if (isFaceDecal || /facecanvas/.test(matName)) {
          const mc = m.clone();
          mc.transparent = true;
          mc.depthWrite = false;
          mc.polygonOffset = true;
          mc.polygonOffsetFactor = -2;
          return mc;
        }

        // Translucent glowing emerald Saiyan Scouter visor glass (FrontSide single-pass keeps eye crystal clear behind lens!)
        if (isGlassLens || /scouterlens/.test(matName)) {
          const mc = m.clone();
          mc.transparent = true;
          mc.opacity = 0.62;
          mc.depthWrite = false;
          mc.side = THREE.FrontSide;
          if (mc.isMeshStandardMaterial) {
            mc.emissive = new THREE.Color(0x16a34a);
            mc.emissiveIntensity = 0.20;
            mc.roughness = 0.14;
            mc.metalness = 0.06;
          }
          return mc;
        }

        // Glowing Electric Cyan Mecha Cores (02 - CYBER) & Glowing Amber Rune Core (05 - GOLEM)!
        if (/cyanglow/.test(matName) && m.isMeshStandardMaterial) {
          const mc = m.clone();
          mc.emissive = new THREE.Color(0x38e4ff);
          mc.emissiveIntensity = 0.88;
          mc.roughness = 0.16;
          mc.metalness = 0.05;
          return mc;
        }
        if (/amberglow/.test(matName) && m.isMeshStandardMaterial) {
          const mc = m.clone();
          mc.emissive = new THREE.Color(0xff9f1c);
          mc.emissiveIntensity = 0.92;
          mc.roughness = 0.18;
          mc.metalness = 0.04;
          return mc;
        }

        // Warm peach subsurface bounce on skin/body/head materials (keep balanced on dark-clothed torso/hood atlases!)
        if (/skin|headskin|torsoskin|face|torso|leotardbody/.test(matName) && m.isMeshStandardMaterial) {
          const mc = m.clone();
          const hasDarkSuit = /prince_torsoskin|ninja_torsoskin|ninja_headskin/.test(matName);
          const hasDarkBreeches = /viking_torsoskin|tutu_leotardbody/.test(matName);
          mc.emissive = new THREE.Color(0xd96e46);
          mc.emissiveIntensity = hasDarkSuit ? 0.03 : (hasDarkBreeches ? 0.08 : 0.14);
          return mc;
        }

        if (!shouldRecolor) return m;

        // Re-tint MawashiCloth only for unbuilt fallback fighters (preserving rope, gold trim, fringe & white Shide!)
        const isTrimOrRope = /gold|fringe|shide|rope|tsuna|knot|tie|white/.test(matName + ' ' + meshName);
        const isMawashiCloth = !isTrimOrRope && /mawashi|belt|loin|aproncloth|tatemitsu/.test(matName + ' ' + meshName);
        if (isMawashiCloth) {
          namedBeltFound = true;
          const mc = m.clone();
          if (mc.map) {
            mc.map = this.createHueShiftedRedTexture(mc.map, targetColor, mawashiHex);
          } else {
            mc.color.copy(targetColor);
          }
          return mc;
        }
        return m;
      });
      node.material = Array.isArray(node.material) ? clonedMats : clonedMats[0];
    });

    // Attach watertight warm dark-brown inverted-hull outlines (#3B241A)
    for (const { node, useThin } of outlineTargets) {
      const outlineMat = useThin ? this._thinOutlineMat : this._outlineMat;
      let outlineMesh;
      if (node.isSkinnedMesh) {
        outlineMesh = new THREE.SkinnedMesh(node.geometry, outlineMat);
        outlineMesh.bind(node.skeleton, node.bindMatrix);
        outlineMesh.frustumCulled = false;
      } else {
        outlineMesh = new THREE.Mesh(node.geometry, outlineMat);
      }
      outlineMesh.name = `${node.name}_Outline`;
      outlineMesh.castShadow = false;
      outlineMesh.receiveShadow = false;
      outlineMesh.renderOrder = -1;
      // Parent directly to the same parent with identical local transform (or child of static mesh at identity!)
      if (node.isSkinnedMesh && node.parent) {
        outlineMesh.position.copy(node.position);
        outlineMesh.rotation.copy(node.rotation);
        outlineMesh.scale.copy(node.scale);
        node.parent.add(outlineMesh);
      } else {
        node.add(outlineMesh);
      }
    }

    // Fallback for single-mesh baked red-mawashi AI exports
    if (shouldRecolor && !namedBeltFound) {
      rootObj.traverse(node => {
        if (!node.isMesh || !node.material || (node.name || '').endsWith('_Outline')) return;
        const mats = Array.isArray(node.material) ? node.material : [node.material];
        const clonedMats = mats.map(m => {
          const mc = m.clone();
          if (mc.map && mc.map.image) {
            mc.map = this.createHueShiftedRedTexture(mc.map, targetColor, mawashiHex);
          }
          return mc;
        });
        node.material = Array.isArray(node.material) ? clonedMats : clonedMats[0];
      });
    }
  }

  createHueShiftedRedTexture(sourceTex, targetColor, mawashiHex) {
    const cacheKey = `${sourceTex.uuid}_${mawashiHex}`;
    if (this._tintedTextureCache.has(cacheKey)) {
      return this._tintedTextureCache.get(cacheKey);
    }

    const img = sourceTex.image;
    const w = img?.width || 0;
    const h = img?.height || 0;
    if (!w || !h) return sourceTex;

    try {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);

      const imgData = ctx.getImageData(0, 0, w, h);
      const data = imgData.data;

      const tr = targetColor.r * 255;
      const tg = targetColor.g * 255;
      const tb = targetColor.b * 255;

      for (let i = 0; i < data.length; i += 4) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];

        if (r > 90 && r > g * 1.45 && r > b * 1.45) {
          const redness = Math.min(1, ((r / Math.max(1, Math.max(g, b))) - 1.45) / 0.65);
          const shade = r / 205;
          data[i] = Math.min(255, Math.round(r * (1 - redness) + tr * shade * redness));
          data[i + 1] = Math.min(255, Math.round(g * (1 - redness) + tg * shade * redness));
          data[i + 2] = Math.min(255, Math.round(b * (1 - redness) + tb * shade * redness));
        }
      }

      ctx.putImageData(imgData, 0, 0);
      const newTex = new THREE.CanvasTexture(canvas);
      newTex.colorSpace = THREE.SRGBColorSpace;
      newTex.flipY = sourceTex.flipY;
      newTex.wrapS = sourceTex.wrapS;
      newTex.wrapT = sourceTex.wrapT;
      this._tintedTextureCache.set(cacheKey, newTex);
      return newTex;
    } catch {
      return sourceTex;
    }
  }
}

export const SumoModelLoader = new SumoModelManager();
