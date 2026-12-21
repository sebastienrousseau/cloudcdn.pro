<!-- SPDX-License-Identifier: Apache-2.0 OR MIT -->

# Stock video credits and provenance

Provenance of videos in `stocks/videos/`. A video not listed here has
no recorded provenance yet.

## cycling-road-1920

- Files: `cycling-road-1920.webm` (AV1, 1920x1080) and
  `cycling-road-1920.mp4` (H.264 High, 1920x1080, faststart).
- Origin: the maintainer's own background video from the
  eaglerex.github.io site, re-encoded from its 1920x1080 source with
  light denoising for the SSG gallery's Cycling theme.
- Rights: the maintainer's own asset; rights confirmed by the maintainer
  on 2026-12-20. Distributed under this repository's licence
  (Apache-2.0 OR MIT).
- Recorded: 2026-12-20.
- SHA-256:

```text
e40d6d19dac11da1506f1a2bb74574b1ffc4534478cb68295a004844bb512cbb  cycling-road-1920.mp4
35f2eecf45caefc5b71b8738e38d02c81dfaecb826711fc8ef5664f258ccd8ab  cycling-road-1920.webm
```

## cycling-road-960 and cycling-road-1280

- Files: `cycling-road-960.webm` and `cycling-road-1280.webm` (AV1
  Main, 10-bit, SVT-AV1 preset 4, VBR 330 and 420 kbit/s) and
  `cycling-road-960.mp4` and `cycling-road-1280.mp4` (H.264 High,
  two-pass 330 and 420 kbit/s, faststart), 960x540 and 1280x720, no
  audio.
- Origin: re-encoded from `cycling-road-1920.mp4` above with light
  denoising (`hqdn3d=2:1.5:3:3`) and Lanczos scaling, so phones and
  laptops fetch a quarter to a third of the 1920 file.
- Rights: as `cycling-road-1920`.
- Recorded: 2026-12-21.
- SHA-256:

```text
4431b1972964ed72b20b44edb5d4164101d005acbddde3ef882fadf00c73b6ad  cycling-road-960.mp4
1b221360d72558dd5628325fdfa125b304018ccc7f997055ac132ade6ed1c360  cycling-road-960.webm
ee19501d96dc2d44f08bc2b76f08546a71f8dcf40e30fc329e4bf2a5a873aba9  cycling-road-1280.mp4
5e88d00cad3657eb089e9c268fcdd16082682741b0fd8ac216e08bc1b08f9792  cycling-road-1280.webm
```
