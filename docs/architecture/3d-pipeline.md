# 3D model licensing and pipeline policy

Order 016 (14 December 2026) restates the licence rule for 3D models and applies the same rule to
images. This page is the licence part of the 3D pipeline. The rest of the pipeline lives in
[`../3d-ktx2.md`](../3d-ktx2.md) and [`../3d-spike.md`](../3d-spike.md).

There is no earlier `3d-pipeline.md` on `feat/vision-phase-a`: WP9's licensing documents are not on
this base, so this file is created here rather than edited, and it carries only the section Order 016
asks for.

## Allowed Licenses (3D Models)

- CC0
- CC-BY (with attribution)
- commercial (paid)

## Rejected Licenses (3D Models)

- CC-BY-SA (decimation = derivative = SA)
- CC-BY-NC (non-commercial)
- CC-BY-ND (no derivatives)
- view-only
- free-for-personal-use-only
- unknown

## Note on CC-BY-SA

Same reason as images: decimation creates a derivative, and CC-BY-SA requires the derivative to be
licensed under SA. Every model is decimated to a level-of-detail budget before it is served, so a
CC-BY-SA model reaches the whole site through the decimated file and forces the site to be SA.

A model whose licence is view-only, personal-use-only or unknown is refused the same way: the
licence gate runs before the model enters the pipeline, and the refusal is recorded rather than
fixed later.
