Place .ply and .splat models here. `npm run dev` and `npm run build` in viewer-web regenerate manifest.json; the root test suite fails if the committed manifest drifts from these files. The browser library loads these files without base64.

The bundled models add about 70 MB to every clone. For new or larger models, prefer Git LFS (`git lfs track "*.ply"`) or hosting them outside the repository, and make sure the deploy target fetches LFS objects.
