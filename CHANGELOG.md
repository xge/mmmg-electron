# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- consistent coloring for global timeline and track explorer

### Changed

- yAxis sliders now operate on absolute values and not percentages
- minimize Event Log per default
- in diff mode the calls that are added/deleted are now longer green/red but use the same color scale as the rest
- in diff mode nodata calls are dashed
- in diff mode added/deleted calls are dotted

### Fixed

- global timeline yAxis dataZoom position (top)

## [0.7.0] - 2023-03-25

### Added

- summed up self times per api to global timeline

## [0.6.5] - 2023-03-13

### Added

- `CHANGELOG.md`
- tooltip toggle in CallPanel
- link axispointer crosshair across x AND y in Call Panel. Removes the need to scale y axes?

### Removed

- unnecessary `Save as Image` functionality in global timeline.

### Fixed

- Update dependencies: `softprops/action-gh-release`, `@vue/eslint-config-typescript`, `electron`, `@types/node`, `eslint-plugin-vue`, `vite`.
- keyboard navigation via arrow keys
- missing event handler for click on bar in global timeline
- placement of markers in global timeline: bars/lines now stack to place markers exactly on line points or bars. this works, because the artificial series now contain `Number.NaN` instead of `0` values.

## [0.6.4] - 2023-03-07

### Added

- Variant De-selection.
