import type { MeshStandardMaterial } from 'three'

// Keep the normal Three lighting, shadow, grading and depth passes. Only
// stressed areas show the underside of the paint and a grazing wet highlight.
export function wetEnamel(material: MeshStandardMaterial) {
  material.customProgramCacheKey = () => 'M6 pressed enamel'
  material.onBeforeCompile = (shader) => {
    const data = 'varying vec3 panelPoint; varying float strain, ridge;'
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 panel; ' + data)
      .replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vec3 loss=panel.xyz-position;
        panelPoint=panel.xyz;
        strain=clamp(.83*loss.y+.74*abs(loss.z),0.,1.);
        ridge=panel.w;
      `,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + data)
      .replace(
        '#include <normal_fragment_begin>',
        `
        #include <normal_fragment_begin>
        vec3 crumpleNormal=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));
        normal=normalize(mix(normal,crumpleNormal,smoothstep(.004,.345,strain)));
        float peel=strain*smoothstep(.32,.865,ridge);
        float abrasions=sin(45.*panelPoint.x + 17.*panelPoint.z + 24.*panelPoint.y);
        float wear=strain*(1.-smoothstep(.046,.092+fwidth(ridge),abs(ridge-.645+.064*abrasions)));
        float substrate=clamp(.611*peel+.67*wear,0.,1.);
        vec3 exposed=vec3(.30,.345,.391)*(.903+.097*abrasions);
        diffuseColor.rgb=mix(diffuseColor.rgb*(1.-.33*strain),exposed,substrate);
        roughnessFactor=mix(roughnessFactor,.169,substrate);
        metalnessFactor=mix(metalnessFactor,.618,substrate);
        vec3 street=reflect(-normalize(vViewPosition),normal);
        float streak=1.-smoothstep(.013,.109,abs(street.y+.135*street.x-.18));
        float graze=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
        totalEmissiveRadiance+=vec3(.63,.802,1.)*substrate*(.027+.473*streak+.317*graze);
      `,
      )
  }
}
