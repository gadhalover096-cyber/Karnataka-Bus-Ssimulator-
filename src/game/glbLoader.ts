import * as THREE from 'three';
import { GLTF, GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { BusId, BusSpec } from '../types/game';

/**
 * Optional external GLB/GLTF model registry per BusId.
 * Leave entries unset when using the procedural multi-part PBR bus builder
 * so zero missing-asset 404 requests occur. Register any hosted .glb URL here
 * (or pass a URL to BusAssetLoader.loadBusGlb) to stream GLB models asynchronously.
 */
export const OPTIONAL_GLB_MODEL_URLS: Partial<Record<BusId, string>> = {};

export interface GlbLoadState {
  status: 'idle' | 'loading' | 'loaded' | 'fallback';
  progress: number; // 0..100
  error?: string;
}

export class BusAssetLoader {
  private manager: THREE.LoadingManager;
  private gltfLoader: GLTFLoader;
  private cache = new Map<string, THREE.Group>();

  constructor(onProgress?: (progressPct: number) => void) {
    this.manager = new THREE.LoadingManager();
    this.manager.onProgress = (_url, loaded, total) => {
      if (total > 0 && onProgress) {
        onProgress(Math.min(100, Math.round((loaded / total) * 100)));
      }
    };
    this.gltfLoader = new GLTFLoader(this.manager);
  }

  public async loadBusGlb(
    url: string,
    spec: BusSpec,
    onProgress?: (pct: number) => void
  ): Promise<THREE.Group | null> {
    if (!url) return null;

    if (this.cache.has(url)) {
      onProgress?.(100);
      return this.cache.get(url)!.clone();
    }

    try {
      const gltf = await new Promise<GLTF>((resolve, reject) => {
        this.gltfLoader.load(
          url,
          resolve,
          (xhr) => {
            if (xhr.lengthComputable && onProgress) {
              onProgress(Math.min(100, Math.round((xhr.loaded / xhr.total) * 100)));
            }
          },
          reject
        );
      });

      const normalized = normalizeGlbBusModel(gltf.scene, spec);
      this.cache.set(url, normalized);
      onProgress?.(100);
      return normalized.clone();
    } catch {
      // Never return a white box placeholder: caller retains/uses procedural multi-part coach
      return null;
    }
  }

  public dispose(): void {
    this.cache.forEach((root) => {
      root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.geometry?.dispose();
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          mats.forEach((m) => m?.dispose());
        }
      });
    });
    this.cache.clear();
  }
}

export function normalizeGlbBusModel(sceneRoot: THREE.Group, spec: BusSpec): THREE.Group {
  const wrapper = new THREE.Group();
  const model = sceneRoot.clone();

  model.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const mesh = child as THREE.Mesh;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      const mat = mesh.material as THREE.MeshStandardMaterial | undefined;
      if (mat && 'envMapIntensity' in mat) {
        mat.envMapIntensity = 1.0;
        mat.needsUpdate = true;
      }
    }
  });

  // Auto-scale to match real Karnataka bus length (spec.length) and ground bottom-center at y=0
  const box = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const currentMaxHoriz = Math.max(0.01, size.z, size.x);
  const scaleFactor = spec.length / currentMaxHoriz;
  model.scale.multiplyScalar(scaleFactor);

  // Recompute bounds after scaling and seat cleanly on ground plane y = 0
  const scaledBox = new THREE.Box3().setFromObject(model);
  const scaledCenter = new THREE.Vector3();
  scaledBox.getCenter(scaledCenter);
  model.position.set(-scaledCenter.x, -scaledBox.min.y, -scaledCenter.z);

  wrapper.add(model);
  return wrapper;
}
