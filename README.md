# MMMG::Electron

The **M**ega**M**ol**M**odule**G**raph Electron variant.

![teaser.png](teaser.png)

## Installation

Currently only Windows is supported. Obtain a copy from the [Releases tab](https://github.com/xge/mmmg-electron/releases) (standalone exe or compressed zip file) and start the application.

**Prerequesites: datasets.** Either convert your own data using the [transformer python script](src/main/static//add_selftime.py) or download and extract the sample data:

- [messung-parcos](https://files.xgerdax.de/messung-parcos.zip), taken from the supplemental of Becher et al.[^1]
- [messung-sc](https://files.xgerdax.de/messung-sc.zip), taken from the supplemental of Schatz et al.[^2]
- [messung-splom](https://files.xgerdax.de/messung-splom.zip), taken from the supplemental of Becher et al.[^1]

[^1]: M. Becher, M. Heinemann, T. Marmann, G. Reina, D. Weiskopf, and T. Ertl, “Accelerating GPU Rendering of 2D Visualizations Using Resolution Scaling and Temporal Reconstruction,” p. 8, 2022, doi: 10.1145/3554944.3554947.
[^2]: K. Schatz et al., “2019 IEEE Scientific Visualization Contest Winner: Visual Analysis of Structure Formation in Cosmic Evolution,” IEEE Comput. Grap. Appl., vol. 41, no. 6, pp. 101–110, Nov. 2021, doi: 10.1109/mcg.2020.3004613.

## Development

The usual:

`git clone git@github.com:xge/mmmg-electron.git`

`yarn install`

`yarn dev`
