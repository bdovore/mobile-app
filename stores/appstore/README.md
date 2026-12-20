# Visuel de recherche App Store — Bdovore

Fichiers :

- `bdovore-search-3840x2560.png` : composition approuvée, plein cadre.
- `bdovore-search-safe-3840x2560.png` : même composition réduite dans la zone de sécurité Apple, fond étendu pour les différents recadrages.

- 3840 × 2560 pixels, format 3:2, PNG opaque en sRGB.
- Accroche : « Votre collection dans la poche. »
- « poche. » utilise un aplat rouge `#A80000` ; les pixels du bord des lettres sont anticrénelés.
- La capture originale de la collection est conservée dans `sources/collection-grid.png` et intégrée sans réinterprétation, avec une mise à l'échelle proportionnelle.
- Le logo original provient de `../../assets/logo_v2.png`.

La direction initiale a été produite avec l'outil intégré de génération d'images. Le prompt de correction est conservé dans `generation-prompt.txt`. Le fichier livré est reconstruit avec AppKit pour préserver les sources et assurer un rouge uni.

Pour régénérer depuis la racine de l'application mobile sur macOS :

```sh
swift -module-cache-path /tmp/bdovore-appstore-swift-cache stores/appstore/render-search.swift
swift -module-cache-path /tmp/bdovore-appstore-swift-cache stores/appstore/render-search.swift --safe-area
```

Vérifier les recadrages par appareil dans l'aperçu App Store Connect avant publication. La version plein cadre conserve la maquette approuvée ; la version `safe` contient les éléments principaux dans le rectangle x: 836, y: 765, largeur: 2168, hauteur: 1030 du gabarit de recherche Apple à 3840 × 2560.
