import * as THREE from "three";
import type { JournalStar } from "@/hooks/useJournalStars";

// Between the planet's edge (4.5) and its orbiting songs (10)
const SHELL_RADIUS = 6.5;
const STAR_SIZE = 1.5;

/** Puts one gold star per journal entry around its element's planet. Returns a function that removes them. */
export function addJournalStars(stars: JournalStar[], planets: Map<string, THREE.Sprite>): () => void {
  const texture = new THREE.TextureLoader().load("/elements/soul-star.webp");
  texture.colorSpace = THREE.SRGBColorSpace;
  // The image is mostly empty margin; use only the middle, where the star is.
  texture.repeat.set(0.5, 0.5);
  texture.offset.set(0.25, 0.273);
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false });

  const groups: THREE.Group[] = [];
  planets.forEach((planet, element) => {
    const own = stars.filter(star => star.element === element);
    if (!own.length || !planet.parent) return;
    const group = new THREE.Group();
    group.position.copy(planet.position);
    own.forEach((star, index) => {
      // Fibonacci sphere, for even spacing however many there are
      const polar = Math.acos(1 - (2 * (index + 0.5)) / own.length);
      const around = Math.PI * (1 + Math.sqrt(5)) * (index + 0.5);
      const sprite = new THREE.Sprite(material);
      sprite.position.setFromSphericalCoords(SHELL_RADIUS, polar, around);
      sprite.scale.set(STAR_SIZE, STAR_SIZE, 1);
      sprite.userData = { journalStar: star, phase: index * 1.3 };
      group.add(sprite);
    });
    planet.parent.add(group); // orbits the sun with its planet
    groups.push(group);
  });
  planets.forEach(planet => { planet.userData.journalStars = groups.find(group => group.parent === planet.parent); });

  return () => {
    groups.forEach(group => group.removeFromParent());
    planets.forEach(planet => { delete planet.userData.journalStars; });
    material.dispose();
    texture.dispose();
  };
}

/** Slow drift around the planet, and a gentle twinkle. */
export function animateJournalStars(planets: Map<string, THREE.Sprite>, elapsed: number) {
  planets.forEach(planet => {
    const group = planet.userData.journalStars as THREE.Group | undefined;
    if (!group) return;
    group.rotation.y = elapsed * 0.06;
    group.children.forEach(star => {
      const size = STAR_SIZE * (1 + Math.sin(elapsed * 2 + star.userData.phase) * 0.12);
      star.scale.set(size, size, 1);
    });
  });
}

/** The star under the pointer, unless a planet or song is in front of it. */
export function journalStarAt(hits: THREE.Intersection[]): { star: JournalStar; object: THREE.Object3D } | null {
  for (const { object } of hits) {
    if (object.userData.journalStar) return { star: object.userData.journalStar, object };
    if (object.userData.elementId || object.userData.slug) return null;
  }
  return null;
}
