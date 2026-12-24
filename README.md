# SolidCat, PURRveyor of SolidCAD

SolidCat is a whole build of [SolidCraft](https://github.com/tangency-labs/solidcraft) with a cat in it:
the cat navigator (a Cat Tree for turning the view, with the cube beside it), a cat theme in day and night
versions, a cat food bowl to start from, and the cat itself, which lives along the bottom of the view while
you work.

Try it in your browser, nothing to install: **https://raykholo.github.io/solidcat/**

![The cat sees the pointer resting nearby, crouches, wiggles, and pounces](https://raw.githubusercontent.com/raykholo/sc-cat/main/media/pounce.gif)

## The cat

The cat is the [sc-cat](https://github.com/raykholo/sc-cat) plugin. SolidCat bundles that same package
as a built-in plugin, so it is the same cat whether you install the plugin in SolidCraft or open
SolidCat. Its behaviours, art, and source are described there.

## Builds

The page is built on the newest SolidCraft release that the cat has been ported to, and the version is shown in
the app's top bar. From v0.1.0 on, desktop builds for Windows (x64), macOS (Apple silicon), and Linux (x86_64) are on
the [releases page](https://github.com/raykholo/solidcat/releases). They are not signed: the release notes say how to
get past the warning at the first start.

The page can come in two halves, so that a first visit waits only for the smaller one. How to switch that on, and how to go
back, is in [site/halves/README.md](site/halves/README.md).

The app's source is the `solidcat-own-look` branch of
[raykholo/solidcraft](https://github.com/raykholo/solidcraft), applied onto the newest public SolidCraft
release by `site/apply.sh`. SolidCraft is free and open source; we add the cat and change nothing else.

## License

MIT for what this repository adds. See [LICENSE](LICENSE) and [ATTRIBUTION.md](ATTRIBUTION.md). SolidCraft
keeps its own license.
