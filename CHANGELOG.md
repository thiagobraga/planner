# Changelog

## [0.62.1](https://github.com/thiagobraga/planner/compare/v0.62.0...v0.62.1) (2026-12-29)


### Fixed

* **deps:** patch semver advisory in site lockfile ([0610c27](https://github.com/thiagobraga/planner/commit/0610c27a8acdc846b07d202d96a386c41dcca526))
* **deps:** patch zod and semver advisories in app lockfile ([efbcec8](https://github.com/thiagobraga/planner/commit/efbcec8257d688daaf8d520258dbcda4617a657b))

## [0.62.0](https://github.com/thiagobraga/planner/compare/v0.61.1...v0.62.0) (2026-12-28)


### Added

* **app:** edit every task field from the panel and the menu ([efa68be](https://github.com/thiagobraga/planner/commit/efa68bed06d16d04b31b0414c2aee0af8fde7834))

## [0.61.1](https://github.com/thiagobraga/planner/compare/v0.61.0...v0.61.1) (2026-12-27)


### Fixed

* **app:** reload once when refreshing after a release ([b132092](https://github.com/thiagobraga/planner/commit/b1320925d582255933c4a9817c9d4f2cfe611ea0))

## [0.61.0](https://github.com/thiagobraga/planner/compare/v0.60.1...v0.61.0) (2026-12-27)


### Added

* **app:** keep the collections sidebar always visible ([1e26cd1](https://github.com/thiagobraga/planner/commit/1e26cd1e9d9c507e1158cc9d0d6c95cc26fd4aec))

## [0.60.1](https://github.com/thiagobraga/planner/compare/v0.60.0...v0.60.1) (2026-12-27)


### Fixed

* **api:** create the default labels at signup ([587683e](https://github.com/thiagobraga/planner/commit/587683e081307bd10b4f4218165f71ee718197fa))


### Changed

* **api:** remove the status seed route ([3c4137f](https://github.com/thiagobraga/planner/commit/3c4137feaa3a1dd2b0a700898e38c44bd652cbcf))
* **app:** stop seeding statuses when a board opens ([4a044c8](https://github.com/thiagobraga/planner/commit/4a044c8337dad02815cd70c0ac4ef61c580d1ab6))
* remove the status seed on opening a board ([80bb64e](https://github.com/thiagobraga/planner/commit/80bb64e510ef32c31b41ca24d745c28a74edbbba))

## [0.60.0](https://github.com/thiagobraga/planner/compare/v0.59.0...v0.60.0) (2026-12-26)


### Added

* **api:** give collections and tasks a status from creation ([01429d3](https://github.com/thiagobraga/planner/commit/01429d3bf28f3f1b0b594f894c2b93f1d197949b))

## [0.59.0](https://github.com/thiagobraga/planner/compare/v0.58.0...v0.59.0) (2026-12-26)


### Added

* **api:** add, change and clear one value among several ([44f49b6](https://github.com/thiagobraga/planner/commit/44f49b644a6d48930895e8260d230ad7256439fe))
* **app:** add a field again and edit each of its values ([744d30f](https://github.com/thiagobraga/planner/commit/744d30fa5ccc0a408fa3068adbe7bee721162515))
* **custom-fields:** allow several values of one field on a task ([08f1ac3](https://github.com/thiagobraga/planner/commit/08f1ac3593c9f2b4802f3788ce43431daecfe4a7))
* **db:** allow several values of a field on one task ([2434e3e](https://github.com/thiagobraga/planner/commit/2434e3ef9e1cfe0c0775f9d3f3b3d4eae15b938c))


### Fixed

* **app:** keep focus on a saved color once it is applied ([57fba9d](https://github.com/thiagobraga/planner/commit/57fba9d33fb9a32a6375f925bc756b5cca4a1543))

## [0.58.0](https://github.com/thiagobraga/planner/compare/v0.57.0...v0.58.0) (2026-12-26)


### Added

* **api:** give custom fields an optional color ([ebbee2d](https://github.com/thiagobraga/planner/commit/ebbee2de2c5e10bd808db999b5da1abdf9dc1694))
* **app:** open a task on its own page and share it ([8f5f9fe](https://github.com/thiagobraga/planner/commit/8f5f9fe9523f75ac44f37573baf4a9d40ef12626))
* **app:** open a task on its own page and share it ([d49edd9](https://github.com/thiagobraga/planner/commit/d49edd9b5e911e06be213cac5e5da8e07bc5a04b))
* **app:** pick a color for a custom field and tint its chips ([e0e21b6](https://github.com/thiagobraga/planner/commit/e0e21b636849427a617fc75e99194448cb1a5e0f))
* **app:** start the task page ([b9ec310](https://github.com/thiagobraga/planner/commit/b9ec3101a3e4714f9fa2d189b0d1b5b3116ccf22))
* **custom-fields:** add a color to custom fields ([97679a3](https://github.com/thiagobraga/planner/commit/97679a3d06ee9670132e81cb8ca8416030ab312f))
* **db:** add a color to custom fields and an id to their values ([31a24bb](https://github.com/thiagobraga/planner/commit/31a24bbaa21420c194d6953f18ce3f4e419a88c5))


### Fixed

* **api:** limit a habit move to the user's own habits ([c778cab](https://github.com/thiagobraga/planner/commit/c778cab2c9532ce533853b1766259bc39948500c))
* **api:** limit a habit move to the user's own habits ([4fef65d](https://github.com/thiagobraga/planner/commit/4fef65d8c3e7f1562871ce8091bae96144318d29))
* **app:** hand a description save in flight to the next surface ([46d06f7](https://github.com/thiagobraga/planner/commit/46d06f7b482a671ef04b87f438eaa2cda86de944))
* **app:** keep the detail panel closed over the task page ([ac06da1](https://github.com/thiagobraga/planner/commit/ac06da1aefd5aa2b75e7f6a2ae4090466a5df867))
* **app:** round task checkboxes at 3px ([faf3cf8](https://github.com/thiagobraga/planner/commit/faf3cf858fe1aed386b4e76f00c6a486622138e6))
* **theme:** off-white pages and 3px task checkboxes ([12b8656](https://github.com/thiagobraga/planner/commit/12b8656ec44de2862d46a437d654fa05b1ab54a5))
* **theme:** replace pure white with off-white in White and Nord Light ([0437521](https://github.com/thiagobraga/planner/commit/043752127265b035017af0b661cd49282e366d88))


### Changed

* **api:** write field values without relying on their primary key ([fe9ef18](https://github.com/thiagobraga/planner/commit/fe9ef18293a3de8d9277536ef43e44e2ece4cfd5))
* **app:** drop comments that repeat the detail code ([7097404](https://github.com/thiagobraga/planner/commit/709740414418f72ce80e1e5b8766449c21f162cd))
* **app:** let any module show the app notice ([da32fbe](https://github.com/thiagobraga/planner/commit/da32fbe174cb33217e5e1e49b92f224951398068))
* **app:** move the open item's data and actions out of the panel ([1f903bd](https://github.com/thiagobraga/planner/commit/1f903bdcd5f56bdad40adae067af4f563dcd5051))
* **app:** name the color picker's portal container ([e0de9c4](https://github.com/thiagobraga/planner/commit/e0de9c4e89db572d9411cd3a5d4a9673395dba92))
* **app:** share the collection trail lookup ([2112078](https://github.com/thiagobraga/planner/commit/2112078cec37ddfd92898734439f5b6aa909c9f9))

## [0.57.0](https://github.com/thiagobraga/planner/compare/v0.56.1...v0.57.0) (2026-12-26)


### Added

* **theme:** modernize the Nord palettes ([0ceac05](https://github.com/thiagobraga/planner/commit/0ceac05257c8c6ee60213fed9f3ab9def97f904f))
* **theme:** modernize the Nord themes ([912177f](https://github.com/thiagobraga/planner/commit/912177fb693baa894e5ea123321e53f18ce4c6dd))


### Fixed

* **app:** hide the pull indicator until a pull starts ([3468b5a](https://github.com/thiagobraga/planner/commit/3468b5ad9d01b8ca8f4f6c72db1a11251ea18e10))
* **nav:** show the light notebook icon in Nord Dark ([f44d3e5](https://github.com/thiagobraga/planner/commit/f44d3e5e7b57f94645109210ff503e07bcde6f48))

## [0.56.1](https://github.com/thiagobraga/planner/compare/v0.56.0...v0.56.1) (2026-12-25)


### Changed

* **app:** extract the collections sidebar header ([2899392](https://github.com/thiagobraga/planner/commit/2899392d50dc0865d3fc1b0a1cd60a2005c4c821))
* **app:** fix strict lint findings in the back and pull hooks ([9666c1c](https://github.com/thiagobraga/planner/commit/9666c1cb5f1523e75b3597a08cdfbed3a19059a1))
* **app:** split the styleguide controls into one component per card ([8be16c3](https://github.com/thiagobraga/planner/commit/8be16c373d1227a453c07970d8c94ac1341343a5))

## [0.56.0](https://github.com/thiagobraga/planner/compare/v0.55.0...v0.56.0) (2026-12-25)


### Added

* **app:** pull to refresh on touch screens ([39c233d](https://github.com/thiagobraga/planner/commit/39c233d7a3706c03b8f9de9b454af2c13f6d7616))

## [0.55.0](https://github.com/thiagobraga/planner/compare/v0.54.3...v0.55.0) (2026-12-25)


### Added

* **app:** open the collections sidebar on every screen ([efbf508](https://github.com/thiagobraga/planner/commit/efbf508550323c42adc9caf3ef0290951c65898f))
* **app:** pin the collections sidebar and push Full width content ([afb4d4e](https://github.com/thiagobraga/planner/commit/afb4d4e27b2a1b98ef8919027265db1ee82f033b))
* **app:** press back twice to exit the installed android app ([65dac34](https://github.com/thiagobraga/planner/commit/65dac34de09b2db6097ea3ee75a15c6f293bcd36))
* **queue:** list commands running or waiting in all worktrees ([aeeeee4](https://github.com/thiagobraga/planner/commit/aeeeee4ecba7e9189d325a68dd66292aa971d29d))


### Changed

* **ci:** split Playwright into three parallel shards ([ae8b677](https://github.com/thiagobraga/planner/commit/ae8b6777d7b50f5d2d762d3b9b335e5d877d4643))

## [0.54.3](https://github.com/thiagobraga/planner/compare/v0.54.2...v0.54.3) (2026-12-24)


### Changed

* move shared inline types ([2b469a1](https://github.com/thiagobraga/planner/commit/2b469a1c5c4a2dad6ab78bdb24e63af953a69cab))

## [0.54.2](https://github.com/thiagobraga/planner/compare/v0.54.1...v0.54.2) (2026-12-24)


### Fixed

* **api:** keep the test database at the checked-out schema ([536b76b](https://github.com/thiagobraga/planner/commit/536b76bbc752d171d1b0c73ca803682c316e6290))
* **api:** let only one process migrate a database at a time ([2ff2c34](https://github.com/thiagobraga/planner/commit/2ff2c344650cab47e77e6cf042ec06cb426edb44))

## [0.54.1](https://github.com/thiagobraga/planner/compare/v0.54.0...v0.54.1) (2026-12-24)


### Fixed

* **app:** limit the first level of a context menu to the viewport ([db68fdd](https://github.com/thiagobraga/planner/commit/db68fddbe118b8622a37875da226178e1a01d3f2))

## [0.54.0](https://github.com/thiagobraga/planner/compare/v0.53.1...v0.54.0) (2026-12-24)


### Added

* **tasks:** custom fields on tasks ([17ebd19](https://github.com/thiagobraga/planner/commit/17ebd1929bbc3e316662e5f9a4e58537c4ad43e9))

## [0.53.1](https://github.com/thiagobraga/planner/compare/v0.53.0...v0.53.1) (2026-12-24)


### Fixed

* **app:** move subtask caret to the left gutter so rows stay 24px ([3b91f44](https://github.com/thiagobraga/planner/commit/3b91f442184a4c7b72b9b7f49525997d30ec37ab))

## [0.53.0](https://github.com/thiagobraga/planner/compare/v0.52.1...v0.53.0) (2026-12-24)


### Added

* **app:** show recognised parts while typing a task ([6f333cc](https://github.com/thiagobraga/planner/commit/6f333ccd99978279e12086d87d1299f3cd5d37ec))

## [0.52.1](https://github.com/thiagobraga/planner/compare/v0.52.0...v0.52.1) (2026-12-24)


### Changed

* **api:** send board positions and labels for returned tasks only ([95b8daa](https://github.com/thiagobraga/planner/commit/95b8daa0811d80750c5872fa11c113717c7ecbf4))

## [0.52.0](https://github.com/thiagobraga/planner/compare/v0.51.0...v0.52.0) (2026-12-24)


### Added

* **deploy:** run production on patched nginx, postgres and redis images ([e11d9cd](https://github.com/thiagobraga/planner/commit/e11d9cd4d11dc0feb1d1ab67109e7fbae249a61d))

## [0.51.0](https://github.com/thiagobraga/planner/compare/v0.50.0...v0.51.0) (2026-12-24)


### Added

* **app:** fade context menus in ([5e44a06](https://github.com/thiagobraga/planner/commit/5e44a0673f81426ecb51f11d7c63eb977fbc9b6f))


### Fixed

* **app:** keep the submenu open on a diagonal move and fade menus in ([ab3879b](https://github.com/thiagobraga/planner/commit/ab3879ba00b24190a62ebd82fafc2a82e0f393ac))
* **app:** keep the submenu open while the mouse heads to it ([4b1ea6b](https://github.com/thiagobraga/planner/commit/4b1ea6bffc2d93a74a5c71b04d49951fecde7545))
* **app:** switch at once on a straight-down move beside a tall panel ([19e89f3](https://github.com/thiagobraga/planner/commit/19e89f370decf85e143c69d4b6a1ac3629a36fc0))

## [0.50.0](https://github.com/thiagobraga/planner/compare/v0.49.0...v0.50.0) (2026-12-24)


### Added

* **cli:** add planner queue for heavy commands ([72a2ff3](https://github.com/thiagobraga/planner/commit/72a2ff365679f4d79bb4c67ee662a4f55941e6e6))
* **cli:** add planner queue test ([4b1e0ae](https://github.com/thiagobraga/planner/commit/4b1e0ae6c4964e55f3f7ee3037fbd6f5bcf6ac3e))
* **cli:** find a free worktree host with planner check host ([cca2502](https://github.com/thiagobraga/planner/commit/cca2502eedad8152c916bdf9354e1f6f1a1a66af))
* **cli:** give each worktree a letter host ([c78b326](https://github.com/thiagobraga/planner/commit/c78b326b5a7387ffe9a70a58fc890590928bdaf9))


### Fixed

* **app:** keep daily rows when completing one right after loading fails ([bb79bdc](https://github.com/thiagobraga/planner/commit/bb79bdc27393252c3eaa38ee8223e7ca3113a3bb))
* **app:** keep daily rows when completing one right after loading fails ([fa2d589](https://github.com/thiagobraga/planner/commit/fa2d589f5e8f5ed579b7e3d365930b75dcdb06b4))

## [0.49.0](https://github.com/thiagobraga/planner/compare/v0.48.0...v0.49.0) (2026-12-24)


### Added

* **agents:** add verification skill, planner CLI, and cleanup the house ([2eb93bd](https://github.com/thiagobraga/planner/commit/2eb93bdaf38069effd8f436e9d8973b5d7e30bc3))
* **cli:** add planner for local stacks and a verification user ([7fc606a](https://github.com/thiagobraga/planner/commit/7fc606a05fefba6f34ce987eaa7a1d322a36a423))

## [0.48.0](https://github.com/thiagobraga/planner/compare/v0.47.1...v0.48.0) (2026-12-23)


### Added

* **app:** mark card priority with a tint, checkbox color and a leading chip ([72ace5b](https://github.com/thiagobraga/planner/commit/72ace5b40135bcb15026b9e578a1b3abefab94d5))
* **app:** task details panel and kanban card adjustments ([01534a0](https://github.com/thiagobraga/planner/commit/01534a05c9a138ddf2f25e8ff729e7ef5ccb36eb))


### Style

* **app:** draw board card borders in a darker shade of the fill ([9ef47e1](https://github.com/thiagobraga/planner/commit/9ef47e12732b33522f42151ea0c3224bb873241a))
* **app:** fill board card chips with the paper color ([767dc9f](https://github.com/thiagobraga/planner/commit/767dc9f7e53f7567512a8b3078608738d210c46b))
* **app:** match the status chip to the other detail chips ([da21170](https://github.com/thiagobraga/planner/commit/da21170130242f145b26bfda6838efd0dd6f70bb))
* **app:** use tags with #, readable priority, field placeholders and a light card date chip ([43af2e3](https://github.com/thiagobraga/planner/commit/43af2e3680d300d8b78596caecd4545d6d140c37))
* **app:** use the list's date and tag chips on board cards ([a20be39](https://github.com/thiagobraga/planner/commit/a20be391f111e0ef129f1fbd91935c86c5d2a4f3))

## [0.47.1](https://github.com/thiagobraga/planner/compare/v0.47.0...v0.47.1) (2026-12-23)


### Fixed

* **app:** clear useless conditional and glob security alerts ([5d8ac49](https://github.com/thiagobraga/planner/commit/5d8ac492cb9ef99170fa4b2ec610878be31a853d))


### Changed

* **app:** remove always-true check in collections page ([829529e](https://github.com/thiagobraga/planner/commit/829529eee80673e7c43e053d7a6ee02a41dbc1e4))

## [0.47.0](https://github.com/thiagobraga/planner/compare/v0.46.1...v0.47.0) (2026-12-23)


### Added

* **app:** tap selects with menu, double tap opens details, hold moves task ([add88c1](https://github.com/thiagobraga/planner/commit/add88c119090419dc758417fe37f9a20976e1790))


### Fixed

* **deps:** update vulnerable api transitive dependencies ([cf93e6f](https://github.com/thiagobraga/planner/commit/cf93e6fdecad748077ce0ce6a42e6ca9fdce13e4))

## [0.46.1](https://github.com/thiagobraga/planner/compare/v0.46.0...v0.46.1) (2026-12-21)


### Fixed

* **collections:** align mobile tree rows with the heading edge ([5b1499d](https://github.com/thiagobraga/planner/commit/5b1499ddabe86f640857032cb3c39a9806e4b30e))
* **collections:** keep mobile tree heading and rows on the dot grid ([f28ecc4](https://github.com/thiagobraga/planner/commit/f28ecc4a64857aabcf498ac455853a6391906b49))


### Style

* **collections:** widen sidebar column to 240px ([1c70732](https://github.com/thiagobraga/planner/commit/1c70732a815a0a21673572136590ff93316d6dd2))

## [0.46.0](https://github.com/thiagobraga/planner/compare/v0.45.0...v0.46.0) (2026-12-19)


### Added

* **api:** add move_completed_to_end preference ([ccaebfc](https://github.com/thiagobraga/planner/commit/ccaebfcea9536c023537d59e80505e14f97f3e5b))
* **app:** add completedLast option to flattenTasks ([4d7b289](https://github.com/thiagobraga/planner/commit/4d7b289638c614bac0e5db21a0110bd8507132ac))
* **app:** drag and indent follow the completed-last display order ([f02b1ee](https://github.com/thiagobraga/planner/commit/f02b1eed4ef54e2a6102297de834f5cd851e5f83))
* **app:** show completed tasks last in List layouts ([639b013](https://github.com/thiagobraga/planner/commit/639b013bb5f8f2e2e5f18dd7460a27c4891f0a4f))
* **app:** show completed tasks last in List layouts ([b0a2447](https://github.com/thiagobraga/planner/commit/b0a24476cb3e06fce8eb561a0493d7f8a00dce23))
* **app:** toggle completed tasks last from the planner menu ([01316fe](https://github.com/thiagobraga/planner/commit/01316feaacac900e676fa02f767b039021a793d1))


### Fixed

* **api:** include move_completed_to_end in the account export ([b9c9ae2](https://github.com/thiagobraga/planner/commit/b9c9ae2147dd363696bcce3ac345fe8b271e3c77))
* **api:** type moveCompletedToEnd in the exported preferences ([462392a](https://github.com/thiagobraga/planner/commit/462392a311982f2b9e5bfe4e333f1fa47a5793dd))
* **app:** count cross-list drop position among top-level siblings ([e119f67](https://github.com/thiagobraga/planner/commit/e119f676c924c07e24a09dc31561f250a3270eef))
* **app:** skip list refetch when only the completed-last order changes ([512ef0f](https://github.com/thiagobraga/planner/commit/512ef0f836487dc245a1cdeafc13d82d71ff21fd))


### Changed

* **api:** move preferences validation to its own module ([e8df9af](https://github.com/thiagobraga/planner/commit/e8df9af5e668999d4f73bb929a1569f7f9f2d716))


### Style

* **api:** fix blank lines left by the preferences validation extraction ([39ef95c](https://github.com/thiagobraga/planner/commit/39ef95c64a6d019b54bc7ed1b7c6dc14173572aa))

## [0.45.0](https://github.com/thiagobraga/planner/compare/v0.44.0...v0.45.0) (2026-12-15)


### Added

* **app:** load 10 cards per board column with Load more ([4939c72](https://github.com/thiagobraga/planner/commit/4939c725e1aca5d9a491af6772c4b74e71164773))
* load 10 cards per Kanban column with Load more ([3473420](https://github.com/thiagobraga/planner/commit/3473420df620e44f4e21fa160923defaca656ebd))


### Fixed

* **api:** splice day moves in board order, tolerate unknown anchor cards ([3843663](https://github.com/thiagobraga/planner/commit/3843663bdf7370dc4c39df07afc030cad24b853c))
* **app:** refetch a layout's view copy when it is shown again ([ee35f16](https://github.com/thiagobraga/planner/commit/ee35f16c7a56ae25b35d3a29b69683fe821280b2))
* **app:** refetch after status seeding while the board is still loading ([31a91d7](https://github.com/thiagobraga/planner/commit/31a91d72a8ef7a50a33c4341ba7e6f3cd960e1ac))


### Changed

* **api:** build column limits without computed property writes ([7af36dc](https://github.com/thiagobraga/planner/commit/7af36dca2fb3a6378c163a96ef3622ce888236b2))
* **app:** split drag apply and preview helpers under the line cap ([59649a4](https://github.com/thiagobraga/planner/commit/59649a4af4573b8af077f28e4482374e1b1b9a44))


### Style

* **app:** give Load more a full 24px row ([58f00e9](https://github.com/thiagobraga/planner/commit/58f00e925cd0c23bb657d6f11c253e2c02c7cf96))
* **app:** use a centered large button for load more ([653853b](https://github.com/thiagobraga/planner/commit/653853befdef42034802d392cbc7115123375d2f))
* **app:** widen load more button and give the list style more room ([6c53033](https://github.com/thiagobraga/planner/commit/6c53033fd0ba97b385507b5272698106a558a1b4))

## [0.44.0](https://github.com/thiagobraga/planner/compare/v0.43.0...v0.44.0) (2026-12-13)


### Added

* **api:** add a CLI that imports spec folders without a model reading them ([9123c5e](https://github.com/thiagobraga/planner/commit/9123c5e9b31dd02272cf9a30cca7460f01642e8a))
* **api:** add MCP tools for sections, labels and statuses ([74a7b21](https://github.com/thiagobraga/planner/commit/74a7b216b1f14eb0dabdbdaecfad5fcca6813a8f))
* **api:** add MCP tools to edit, archive and delete collections ([17f2553](https://github.com/thiagobraga/planner/commit/17f2553cc3c81f6ce90394b0ba58632edc9c4533))
* **api:** add MCP tools to manage habits and habit groups ([3ef9e12](https://github.com/thiagobraga/planner/commit/3ef9e12f93bfd01dbdcd7d947cdbc7b20cee6ce8))
* **api:** add task reorder, postpone and bulk update MCP tools ([d86a161](https://github.com/thiagobraga/planner/commit/d86a161f1e70d0735c0521854f36cc41bab008bd))
* **api:** import many Markdown specs with card fields in one call ([1ad93b0](https://github.com/thiagobraga/planner/commit/1ad93b05c73e613b247ab39a9f47b448a1180f10))
* **api:** let agents edit and delete comments ([d44ddc2](https://github.com/thiagobraga/planner/commit/d44ddc2d268b0a3f208ccdd6c9fe8e0736f28481))
* **api:** let agents manage all Planner data and import in bulk ([fd959c9](https://github.com/thiagobraga/planner/commit/fd959c996cf24963338dc435d993e4e4c1d6e69e))
* **api:** meter MCP per token and accept import-sized requests ([208d0db](https://github.com/thiagobraga/planner/commit/208d0dbff726bc559475ce156bcc6ae592dd1239))
* **api:** record activity for habit, collection, label and status changes ([9c5fd24](https://github.com/thiagobraga/planner/commit/9c5fd24f17fadc469bf1a57dc7371a175730e9fc))
* **app:** word the new activity events in the agent activity list ([b70bf57](https://github.com/thiagobraga/planner/commit/b70bf577b5be7358196c6c9fea1cd998ef194451))


### Fixed

* **api:** read imported spec files through one handle ([bc30008](https://github.com/thiagobraga/planner/commit/bc300087c83a1ba4c045f49a4f000578feb92345))


### Changed

* **api:** split the habit and status services below the line limit ([fd2760b](https://github.com/thiagobraga/planner/commit/fd2760b11b4f761db0cf55db7ca78c23d36dc7ff))

## [0.43.0](https://github.com/thiagobraga/planner/compare/v0.42.0...v0.43.0) (2026-12-13)


### Added

* **mcp:** list and filter tasks by status ([b958ed8](https://github.com/thiagobraga/planner/commit/b958ed837b71f4c966acd480fdccce7670dcd79d))
* **mcp:** list and move tasks by status ([1bb23b3](https://github.com/thiagobraga/planner/commit/1bb23b3ec52c78ee675d9310432a9076f08eeec0))


### Fixed

* **filters:** accept hyphenated collections and escaped status names ([8062086](https://github.com/thiagobraga/planner/commit/80620861dff9b83115dc8f560d377c238bd6ef3e))
* **mcp:** keep each status listing on one filterable line ([3138a77](https://github.com/thiagobraga/planner/commit/3138a7712b143da15ec63c2fb3b8d4a3772b3a84))
* **mcp:** match status names literally and by unicode case ([28b8010](https://github.com/thiagobraga/planner/commit/28b80101267aff33c589615ac40bcac6f2653428))

## [0.42.0](https://github.com/thiagobraga/planner/compare/v0.41.0...v0.42.0) (2026-12-09)


### Added

* **daily:** always show Organize right-aligned on Migrate ([0d4f836](https://github.com/thiagobraga/planner/commit/0d4f83697e1da4230dca8a8a3a13d9cf52ff44e2))
* **habits:** show small disabled dots for future timeline days ([49839cb](https://github.com/thiagobraga/planner/commit/49839cb480751ebc2576070d2c3afb0b649b104c))


### Fixed

* **boards:** keep card widths stable beneath detail overlays ([cdd7011](https://github.com/thiagobraga/planner/commit/cdd701192e91a9d0424a604bb61ef8011309d117))
* **cards:** format inverted date chips from preferences ([e0219d9](https://github.com/thiagobraga/planner/commit/e0219d94f95d37ae4d18209c0a7fc97886cdb37e))
* **inbox:** preserve focus and identify date chips ([04952fc](https://github.com/thiagobraga/planner/commit/04952fc93afb6bec9d5b7c99792705f13a54d8ec))
* **layout:** align topbar, page headings, and dot grid across all widths ([b828527](https://github.com/thiagobraga/planner/commit/b828527be57c30f4b8455a7784b6939688b146df))
* **ui:** align layout grid, organize on migrate, and polish habits and collections ([35abac0](https://github.com/thiagobraga/planner/commit/35abac0ddfd85f59d60ca763e6b913d0f721a8df))
* **ui:** remove color menu toggle reopen and cache saved colors ([66f9a97](https://github.com/thiagobraga/planner/commit/66f9a9787e553bda9abad3be370e3a6c8021966b))


### Style

* **collections:** center breadcrumb dot in 24px cell and use text-xs in sidebar list ([b526b50](https://github.com/thiagobraga/planner/commit/b526b505a015ee671740f29ddb1ec3556bccc73b))
* **habits:** show disabled empty circles for future timeline days ([2df8178](https://github.com/thiagobraga/planner/commit/2df817840cc04e37de12d30b667ef112049e9c77))

## [0.41.0](https://github.com/thiagobraga/planner/compare/v0.40.2...v0.41.0) (2026-12-09)


### Added

* **mcp:** add create_collection with nested parents ([6890af3](https://github.com/thiagobraga/planner/commit/6890af3c98ceb611472baa1a7d9b54437da7da0a))
* **mcp:** create nested collections with initial views ([a61ad27](https://github.com/thiagobraga/planner/commit/a61ad27a8e5c85965ceba2e1998a701725d0ab64))
* **settings:** show collection_created in token activity ([429a041](https://github.com/thiagobraga/planner/commit/429a0416fc34a7876c57cc98c2d1da77b1f5a659))
* **tasks:** postpone recurring tasks and separate date display preference ([dc9889c](https://github.com/thiagobraga/planner/commit/dc9889cf4555ef77dda87b5c2ad62bc01772d53e))
* **tasks:** preview the postpone date and show short days without commas ([74eb2b3](https://github.com/thiagobraga/planner/commit/74eb2b310e4ef18c5514c41a5309a81255663f3a))
* **ui:** refine scheduling, menus, task rows, and detail layout ([61a6821](https://github.com/thiagobraga/planner/commit/61a682132f9e697269d0850ba0615a533abf6a7e))
* **ui:** refine task scheduling and collection workflows ([ab568e5](https://github.com/thiagobraga/planner/commit/ab568e5ec83a89b6b96c9a159bd89ee122fef816))


### Fixed

* **collections:** validate view, cap saved modes and map duplicate races ([b719070](https://github.com/thiagobraga/planner/commit/b7190703e367b4bd4f123ad156c94d127f7e6fe2))
* **parser:** reject bare hours above 23 ([7d685e9](https://github.com/thiagobraga/planner/commit/7d685e922bffbb39e57fc06f58d1afd39f0725c2))
* **tasks:** move collection-menu tasks through structural endpoint ([e4e5ef1](https://github.com/thiagobraga/planner/commit/e4e5ef1328a58dee89e5336930138ac5b778e96c))
* **tasks:** reopen collapsed subtasks on move and focus the visible neighbour after delete ([37a7387](https://github.com/thiagobraga/planner/commit/37a73875ce9bfd8cac3966d8d8ad1d43e01cdd04))
* **tasks:** skip same-collection moves and move subtasks from Daily ([85bf955](https://github.com/thiagobraga/planner/commit/85bf9557f1067349918bb9fc64bdfc1ef5d9c43c))
* **ui:** indent nested collections in the menu and shorten the submenu ([875490b](https://github.com/thiagobraga/planner/commit/875490bc9e3a734a9a74e736a0b65ffc8bf61d06))
* **ui:** keep date picker reachable by keyboard and protect unsaved edits ([18054b4](https://github.com/thiagobraga/planner/commit/18054b4b74761d99d5e4480eec0de722a012222b))
* **ui:** keep long collection submenu scrollbar visible ([d94032c](https://github.com/thiagobraga/planner/commit/d94032ccf00d9dcc073e6dd110ae518bcfd11485))


### Changed

* **collections:** always run the parent check through a helper ([d1cf91b](https://github.com/thiagobraga/planner/commit/d1cf91bf73067254ca20410cc5bd2899c8b1793d))
* **daily:** shorten collection assign handler ([5223854](https://github.com/thiagobraga/planner/commit/5223854347d77498edd6db64d46f5b6e5a7ee572))
* **ui:** split oversized menu, settings, and locale modules ([c0a2b5a](https://github.com/thiagobraga/planner/commit/c0a2b5ae22dd0a44396bb92e1a34716b1aba04bb))

## [0.40.2](https://github.com/thiagobraga/planner/compare/v0.40.1...v0.40.2) (2026-12-08)


### Changed

* **app:** preload task detail and document editor ([0061eb8](https://github.com/thiagobraga/planner/commit/0061eb8fcc724d8aec25694d4e9199a91aa0aeb0))
* **app:** preload task detail and document editor ([3c6e622](https://github.com/thiagobraga/planner/commit/3c6e622f5afe9860ceee0c0e3bb57e1150aefe87))


### Style

* **app:** reduce checkbox mark size ([0d6d94f](https://github.com/thiagobraga/planner/commit/0d6d94f4800fa2cbed745c95e5d9242e19f50ece))

## [0.40.1](https://github.com/thiagobraga/planner/compare/v0.40.0...v0.40.1) (2026-12-08)


### Fixed

* **board:** hide empty column count and tighten card checkbox radius ([4755a43](https://github.com/thiagobraga/planner/commit/4755a434083b2a0d5f6d4f23b41d500602a92752))
* **deps:** resolve ws, engine.io and cross-spawn advisories and pin setup-node comment ([4388d6e](https://github.com/thiagobraga/planner/commit/4388d6e6f9a7ad39453ee3d051f83c9b529e36e7))
* **e2e:** realign habit and kanban playwright specs ([4d5b6a4](https://github.com/thiagobraga/planner/commit/4d5b6a43c4ec01744e515b0f551bca07c185b3b7))
* **layout:** anchor dot grid and top bar to one page column ([7b608a9](https://github.com/thiagobraga/planner/commit/7b608a98cec7fecfbe1ffaa829768a880c902b0f))
* **styles:** keep main column centered with scrollbar gutters on both edges ([109b833](https://github.com/thiagobraga/planner/commit/109b833d350aa746686c889fbbba18d7e9ed0582))
* **ui:** unify add-task placeholder and rename Colunas to Kanban ([63ad7cc](https://github.com/thiagobraga/planner/commit/63ad7cc55f0a6c06dbadd6bc4f42b88bdbead1c2))


### Changed

* **app:** split index.css and pt-BR catalog under the line limit ([9933aab](https://github.com/thiagobraga/planner/commit/9933aabe7cd226d7c718af551d5b043afaa7e07c))


### Style

* **scrollbars:** use one thumb color with a 0.25s fade ([4f2be72](https://github.com/thiagobraga/planner/commit/4f2be726f63d063ef360e5e4196c0c8dd53036e1))

## [0.40.0](https://github.com/thiagobraga/planner/compare/v0.39.8...v0.40.0) (2026-11-24)


### Added

* **ui:** unify task row chips, right alignment, topbar tabs, and floating detail panel ([d55f2bb](https://github.com/thiagobraga/planner/commit/d55f2bb05f45073e4c096399ce21fd84eda91119))


### Fixed

* **daily:** restore rows after rejected deletion ([16e5660](https://github.com/thiagobraga/planner/commit/16e56607e477bd984bc347fce288fcd166d729d7))

## [0.39.8](https://github.com/thiagobraga/planner/compare/v0.39.7...v0.39.8) (2026-11-24)


### Fixed

* **deps:** resolve minimatch dependabot alert 94 ([1b8b94d](https://github.com/thiagobraga/planner/commit/1b8b94d168b37a632c21abbc4e8fd4c96c19e9a8))

## [0.39.7](https://github.com/thiagobraga/planner/compare/v0.39.6...v0.39.7) (2026-11-24)


### Changed

* **deploy:** retire postgres 16 cutover tooling ([e869690](https://github.com/thiagobraga/planner/commit/e8696909b246ad4513c3f2ac3378583e66e0abe8))

## [0.39.6](https://github.com/thiagobraga/planner/compare/v0.39.5...v0.39.6) (2026-11-22)


### Fixed

* **detail:** return collection and status in task detail response ([c1e6071](https://github.com/thiagobraga/planner/commit/c1e6071cd6b6721aa0b0b05da75e82fcf8c5281c))
* **detail:** return collection and status in task detail response ([94ce2f3](https://github.com/thiagobraga/planner/commit/94ce2f3467e0c921d60a88f81a38cce2b18e1d9d))


### Changed

* **api:** move task detail queries to repository ([d7788c9](https://github.com/thiagobraga/planner/commit/d7788c9bba01e6d1f21503d4e0098820311a67fa))
* **app:** cache Intl formatters and trim toolbar resize work ([98c586e](https://github.com/thiagobraga/planner/commit/98c586e3807cf21dd9961c1bac0a3abddf4c1315))

## [0.39.5](https://github.com/thiagobraga/planner/compare/v0.39.4...v0.39.5) (2026-11-21)


### Fixed

* **tests:** compare font URL hosts exactly ([644bf9e](https://github.com/thiagobraga/planner/commit/644bf9edd56008ccd78fa3a27eee42113cdf2dfd))


### Changed

* **app:** reduce startup bundle and harden production edge ([7c1f2ab](https://github.com/thiagobraga/planner/commit/7c1f2ab60de2fbe98ee9019f3a09fafa14eecdbc))

## [0.39.4](https://github.com/thiagobraga/planner/compare/v0.39.3...v0.39.4) (2026-11-21)


### Fixed

* **ui:** close popovers on any outside press ([fdc004d](https://github.com/thiagobraga/planner/commit/fdc004d249c20b3a255bdb06f66ded572596aeb7))

## [0.39.3](https://github.com/thiagobraga/planner/compare/v0.39.2...v0.39.3) (2026-11-21)


### Fixed

* **menu:** close context menus on any outside press ([dc1504b](https://github.com/thiagobraga/planner/commit/dc1504bc7df0ba3090e64ae620a6385a9a0728d6))

## [0.39.2](https://github.com/thiagobraga/planner/compare/v0.39.1...v0.39.2) (2026-11-21)


### Changed

* **api:** extract view service types ([3e3b1be](https://github.com/thiagobraga/planner/commit/3e3b1be4bb605758e03f260302ed0b8b6753f596))
* finish dedicated type files ([6bfcc56](https://github.com/thiagobraga/planner/commit/6bfcc5613f0b03c36c87574034221d1aeffeb731))

## [0.39.1](https://github.com/thiagobraga/planner/compare/v0.39.0...v0.39.1) (2026-11-21)


### Fixed

* **navigation:** release tab focus after pointer clicks ([5868ba7](https://github.com/thiagobraga/planner/commit/5868ba7f52fe25058f81565e9859a506eb37df07))

## [0.39.0](https://github.com/thiagobraga/planner/compare/v0.38.8...v0.39.0) (2026-11-21)


### Added

* **postgres:** rehearse and gate the PostgreSQL 18 cutover ([1371c36](https://github.com/thiagobraga/planner/commit/1371c3664761a2094809d4dfe135f1af24631406))


### Fixed

* **postgres:** bind the cutover to the production database service ([57adb81](https://github.com/thiagobraga/planner/commit/57adb81dd5683792c81dff3c6e8b4d099711be2c))
* **postgres:** keep backup parent directories private ([964e55e](https://github.com/thiagobraga/planner/commit/964e55e3ad9fa6d98b34245e487dc349e28ec5e6))

## [0.38.8](https://github.com/thiagobraga/planner/compare/v0.38.7...v0.38.8) (2026-11-20)


### Fixed

* resolve main conflicts and restore ci checks ([e880367](https://github.com/thiagobraga/planner/commit/e880367343d33bc1e62591927feda6bc5dfca6ca))


### Changed

* extract hook and api types ([ba0ebcc](https://github.com/thiagobraga/planner/commit/ba0ebcc225fe69db1b057d0b293379b44cf590f6))

## [0.38.7](https://github.com/thiagobraga/planner/compare/v0.38.6...v0.38.7) (2026-11-20)


### Fixed

* **app:** reveal scrollbar thumbs on hover and focus ([7963a59](https://github.com/thiagobraga/planner/commit/7963a59ed29346b1b411f2d0123c55c0300d109e))


### Style

* **app:** show subtle scrollbars only on hover ([60ddec6](https://github.com/thiagobraga/planner/commit/60ddec643086067cd630d7981fa8bba66580adfe))

## [0.38.6](https://github.com/thiagobraga/planner/compare/v0.38.5...v0.38.6) (2026-11-20)


### Fixed

* **collections:** list subcollections in the title menu in sidebar order ([8409a3a](https://github.com/thiagobraga/planner/commit/8409a3aca5485d3d6f5ed6bda6fb54b36b7cd8f3))


### Changed

* **habits:** refetch once per burst of remote habit changes ([e426de5](https://github.com/thiagobraga/planner/commit/e426de5b1039b2a05545aa45a3d1ece624d113d2))
* **sync:** refetch collection and inbox views once per burst of changes ([19f1e11](https://github.com/thiagobraga/planner/commit/19f1e11e7a0cb7b4bea6432d766b1573b26d9dc6))

## [0.38.5](https://github.com/thiagobraga/planner/compare/v0.38.4...v0.38.5) (2026-11-20)


### Fixed

* **detail:** return focus to the editor at once after adding a subtask ([6cbc780](https://github.com/thiagobraga/planner/commit/6cbc780477d6d5ea241eb3e8fae4d4741eddaade))
* **detail:** return focus to the editor at once after adding a subtask ([d66c694](https://github.com/thiagobraga/planner/commit/d66c694f5147c501fa68da4f767f9a2b15bf7c98))

## [0.38.4](https://github.com/thiagobraga/planner/compare/v0.38.3...v0.38.4) (2026-11-20)


### Fixed

* **tasks:** move subtasks with their parent when its date changes ([9a97db8](https://github.com/thiagobraga/planner/commit/9a97db8af0f997c96822644a1aee42ed076cb6d6))


### Changed

* **board:** one view request and no status seed per board load ([c0d1f86](https://github.com/thiagobraga/planner/commit/c0d1f86f62ca28591e84a478b467d462635f7486))

## [0.38.3](https://github.com/thiagobraga/planner/compare/v0.38.2...v0.38.3) (2026-11-20)


### Fixed

* **app:** let shift right click open the browser menu everywhere ([6468a90](https://github.com/thiagobraga/planner/commit/6468a900f71f2e4a740e941db78576c684a4c860))


### Style

* **board:** set card titles to weight 500 ([52dd103](https://github.com/thiagobraga/planner/commit/52dd103f5d95bee4e1b27ae1e324343236787481))
* **board:** set card titles to weight 500 ([e449e5a](https://github.com/thiagobraga/planner/commit/e449e5a3f27129a6bf407f2780221f3046a66315))

## [0.38.2](https://github.com/thiagobraga/planner/compare/v0.38.1...v0.38.2) (2026-11-20)


### Fixed

* **detail:** keep inserted subtask blocks and refresh lists behind the panel ([c20e4d5](https://github.com/thiagobraga/planner/commit/c20e4d50b2a7e9599eac96d328ef6e46bc1a39b6))

## [0.38.1](https://github.com/thiagobraga/planner/compare/v0.38.0...v0.38.1) (2026-11-20)


### Fixed

* **optimistic:** roll back only on real failure and keep newer edits ([f091d4e](https://github.com/thiagobraga/planner/commit/f091d4e146861944309643068e21df6d14404336))
* **optimistic:** roll back only on real failure and keep newer edits ([7339814](https://github.com/thiagobraga/planner/commit/7339814212925631a5a6092bd54d6af9fa667f03))

## [0.38.0](https://github.com/thiagobraga/planner/compare/v0.37.3...v0.38.0) (2026-11-20)


### Added

* **comments:** record which token or app wrote a comment ([ca975dc](https://github.com/thiagobraga/planner/commit/ca975dce4e8fbd49e488b0d2ce682bcc93f8989c))
* **detail:** show agent claim, comment author and comment links ([37e9713](https://github.com/thiagobraga/planner/commit/37e971327c51366d89b907993d36920e1f9f1766))
* **detail:** show agent claim, comment author and links ([2a99d97](https://github.com/thiagobraga/planner/commit/2a99d978c80dd53ba530b588b402be2712c51efd))
* **tasks:** return the active agent claim with task details ([a01abc7](https://github.com/thiagobraga/planner/commit/a01abc7ec664e7694125d3454133ad8cb549cc22))

## [0.37.3](https://github.com/thiagobraga/planner/compare/v0.37.2...v0.37.3) (2026-11-20)


### Fixed

* **inbox:** never delete subtasks or notes as a side effect ([adac005](https://github.com/thiagobraga/planner/commit/adac00517365684ed5a7e88487a603c96eca11ea))
* **inbox:** split InboxPage and guard deletes of subtasks and notes ([4e9df15](https://github.com/thiagobraga/planner/commit/4e9df158a067bf2f743bee302fe0c4a5ef2ab294))


### Changed

* **inbox:** move task, capture and section handlers into hooks ([3aaa6b1](https://github.com/thiagobraga/planner/commit/3aaa6b171071449a7ea0de76ae70c02e3666c184))

## [0.37.2](https://github.com/thiagobraga/planner/compare/v0.37.1...v0.37.2) (2026-11-20)


### Fixed

* **tasks:** never delete subtasks or notes as a side effect ([3e80478](https://github.com/thiagobraga/planner/commit/3e804789bb15ad11463b116a400ed2c6bf79cb83))
* **tasks:** never delete subtasks or notes as a side effect ([0aecd47](https://github.com/thiagobraga/planner/commit/0aecd47098c688a2241fc16020257ec943692850))

## [0.37.1](https://github.com/thiagobraga/planner/compare/v0.37.0...v0.37.1) (2026-11-20)


### Fixed

* **import:** file imported tasks in a status column ([30a1482](https://github.com/thiagobraga/planner/commit/30a1482b138e82bf8e0aee2ad3375bcec69fd62c))

## [0.37.0](https://github.com/thiagobraga/planner/compare/v0.36.0...v0.37.0) (2026-11-20)


### Added

* **account:** include task documents in the data export ([c73b69d](https://github.com/thiagobraga/planner/commit/c73b69d31aa982a19e2bfd334a8dbc4ab271e96b))
* **account:** include task documents in the data export ([065a23b](https://github.com/thiagobraga/planner/commit/065a23bb6104b5636d0734863e0ee22b40612a62))
* **documents:** render a document as readable markdown ([7e2b1a8](https://github.com/thiagobraga/planner/commit/7e2b1a8a0cde1599e4b3535fc551d600bf352fed))

## [0.36.0](https://github.com/thiagobraga/planner/compare/v0.35.0...v0.36.0) (2026-11-20)


### Added

* **import:** markdown spec import with dry run, manifest and undo ([15ed492](https://github.com/thiagobraga/planner/commit/15ed4926153ccf6fc744c0a5e1388451872f8f21))

## [0.35.0](https://github.com/thiagobraga/planner/compare/v0.34.0...v0.35.0) (2026-11-20)


### Added

* **detail:** nest an embedded task's subtasks under its block ([cc63dfd](https://github.com/thiagobraga/planner/commit/cc63dfdd41c6e38e46aaa86382e2bf01ab016876))


### Fixed

* **collections:** line the tree heading up with the brand in full width ([1dae073](https://github.com/thiagobraga/planner/commit/1dae073331b7b33ae21f93a786fdf3f581f3d17b))


### Style

* **board:** card tint, quiet border and one-line preview rows ([3b707df](https://github.com/thiagobraga/planner/commit/3b707dffbbfbb70cfc20d13c28354d4cfe2f7de3))
* **board:** fill the collection pane and count cards per column ([8b5c8f8](https://github.com/thiagobraga/planner/commit/8b5c8f87a455c095c07aa14032145d2321f21356))
* **collections:** match the collection page to the approved design ([eb5784b](https://github.com/thiagobraga/planner/commit/eb5784b7f6919117ffee65d2c146354b58210b11))
* **detail:** match the panel to the approved mock ([2961728](https://github.com/thiagobraga/planner/commit/29617284d361b3d083c58bbda93eabe66a0e4a99))

## [0.34.0](https://github.com/thiagobraga/planner/compare/v0.33.0...v0.34.0) (2026-11-20)


### Added

* **mcp:** add document, comment, claim and batch task tools (S7) ([35f575e](https://github.com/thiagobraga/planner/commit/35f575e35d977dc1bd9d4990f6f4f687e61130fe))

## [0.33.0](https://github.com/thiagobraga/planner/compare/v0.32.0...v0.33.0) (2026-11-20)


### Added

* **board:** compact parent cards and embedded task blocks (S6) ([c24ac84](https://github.com/thiagobraga/planner/commit/c24ac84530e5ba720ccc223de3fd545a7e7c2814))
* **board:** compact parent cards with a five-row preview ([4a481c2](https://github.com/thiagobraga/planner/commit/4a481c27b20e79213347f0dba3add726395cbb38))
* **detail:** embed real task blocks in the description ([074e64e](https://github.com/thiagobraga/planner/commit/074e64e137505d21b511121e9e904430c6e6b727))


### Changed

* **detail:** keep the panel mode in the store and share subtree helpers ([83f1788](https://github.com/thiagobraga/planner/commit/83f178820be951da2f4941bbe756c66b90f88b35))

## [0.32.0](https://github.com/thiagobraga/planner/compare/v0.31.1...v0.32.0) (2026-11-20)


### Added

* **app:** open tasks in a detail panel with rich descriptions ([47005d3](https://github.com/thiagobraga/planner/commit/47005d36089da822ac9c607646f02bbced2255af))

## [0.31.1](https://github.com/thiagobraga/planner/compare/v0.31.0...v0.31.1) (2026-11-20)


### Fixed

* **api:** harden task document access, concurrency and validation ([2dfde0d](https://github.com/thiagobraga/planner/commit/2dfde0d8b012fda4b06cd7631daf6272d587569b))
* **api:** harden task document access, concurrency and validation ([3e8be4a](https://github.com/thiagobraga/planner/commit/3e8be4a81d5e9f17931f42613241242cb46bc282))

## [0.31.0](https://github.com/thiagobraga/planner/compare/v0.30.0...v0.31.0) (2026-11-20)


### Added

* **collections:** add split panes, dot color picker, header menu and inline inputs ([64bb73c](https://github.com/thiagobraga/planner/commit/64bb73c4974cc5ab87c83a5ac3d22554c645e80a))
* **collections:** refine tree sidebar, split panes, dot color picker and PWA theme-color ([c68c3d4](https://github.com/thiagobraga/planner/commit/c68c3d4d737592b4f9e8b361f67f4e60cc99d4e0))


### Fixed

* **collections:** harden split panes, a11y, mobile layout and theme isolation ([bea0456](https://github.com/thiagobraga/planner/commit/bea0456c3f2b5dba9f5a54dc605541df0ee80cac))
* **pwa:** sync theme-color meta pre-paint and on theme switches ([886a020](https://github.com/thiagobraga/planner/commit/886a020f68817994f805a1b53cf20ace0aab411c))


### Style

* **collections:** refine tree sidebar width, border and floating toggles ([7b12274](https://github.com/thiagobraga/planner/commit/7b1227415efc4f7fc72938e364abc54c1453a5c3))

## [0.30.0](https://github.com/thiagobraga/planner/compare/v0.29.1...v0.30.0) (2026-11-19)


### Added

* **api:** store rich task documents with revisions ([a59019b](https://github.com/thiagobraga/planner/commit/a59019ba84d9128be92f925c5c616a77c0cd0d7e))


### Fixed

* **api:** refuse NUL characters in document text ([7ba8908](https://github.com/thiagobraga/planner/commit/7ba89087be9c00feadb695288e0e486ca273c555))

## [0.29.1](https://github.com/thiagobraga/planner/compare/v0.29.0...v0.29.1) (2026-11-19)


### Fixed

* **toolbar:** improve phone calendar, view sheet and reorganize button ([8ff3b39](https://github.com/thiagobraga/planner/commit/8ff3b39f55f1ff7b8050aa37081110b03a3c9757))
* **toolbar:** omit desktop menu action on phones ([c565855](https://github.com/thiagobraga/planner/commit/c5658555c3c7fa45ab65b706c289b7b88bd6c8f1))

## [0.29.0](https://github.com/thiagobraga/planner/compare/v0.28.2...v0.29.0) (2026-11-19)


### Added

* **api:** add scoped mutation runner ([259090e](https://github.com/thiagobraga/planner/commit/259090e613829c79c0bbd6bc03592e35b4e708ae))
* **api:** publish comment sync events ([4d1b224](https://github.com/thiagobraga/planner/commit/4d1b224bb0437032a75e32b032e9225b690f8842))
* **app:** refresh comment threads on comment sync events ([73617e2](https://github.com/thiagobraga/planner/commit/73617e2b0fe8bfe3ee8425747bdecba6b1d44d24))


### Fixed

* **api:** keep a stalled redis from holding committed mutations ([2808f58](https://github.com/thiagobraga/planner/commit/2808f58a78d743a2cb9a2fe98506c536756bbe89))
* **collections:** follow the page column and quiet the tree pane ([96b005a](https://github.com/thiagobraga/planner/commit/96b005af8e927c507b0b9bc09f25545d837aecac))
* **collections:** restore collapsing tree rows at every level ([9c41284](https://github.com/thiagobraga/planner/commit/9c41284662ff219f12f8c72cb5bd017d4f0307de))
* **collections:** restore tree collapse and follow page width ([38c8cee](https://github.com/thiagobraga/planner/commit/38c8ceedcf186cbd2a2155458cfc086843ca9a43))


### Changed

* **api:** add scoped mutation runner and comment sync ([c0f0231](https://github.com/thiagobraga/planner/commit/c0f0231683ddf678a0d30751be7ecc4a4b616008))
* **api:** run createTask and deleteTask through the mutation runner ([d671e64](https://github.com/thiagobraga/planner/commit/d671e6460e1d7713e2def5914da1a99b2c53cf61))
* **contracts:** share sync and comment wire types ([0830b9d](https://github.com/thiagobraga/planner/commit/0830b9d335b8f269a8b7f5e3bf8f176005032c85))

## [0.28.2](https://github.com/thiagobraga/planner/compare/v0.28.1...v0.28.2) (2026-11-19)


### Fixed

* **i18n:** move error boundary strings to their own catalog ([dad2d26](https://github.com/thiagobraga/planner/commit/dad2d26958f78dd12ab61cd39d6820f6ff9dc696))
* **pwa:** recover from blank screen with error boundary and chunk reload ([f57a7ae](https://github.com/thiagobraga/planner/commit/f57a7ae0f17163a272749016a16fec5f4db594b2))
* **pwa:** recover from blank screen with error boundary and chunk reload ([06ec855](https://github.com/thiagobraga/planner/commit/06ec85537769450087c5acc901a338e338cccc87))

## [0.28.1](https://github.com/thiagobraga/planner/compare/v0.28.0...v0.28.1) (2026-11-19)


### Style

* **toolbar:** make menu triggers small buttons like today ([cc92c5e](https://github.com/thiagobraga/planner/commit/cc92c5eebd99470b27d81da0a537b14d8ee4d401))
* **toolbar:** make menu triggers small buttons like today ([de20c5c](https://github.com/thiagobraga/planner/commit/de20c5cb02b3e286d4b204dcdc9f1f60775bd077))

## [0.28.0](https://github.com/thiagobraga/planner/compare/v0.27.2...v0.28.0) (2026-11-19)


### Added

* **collections:** keep the tree alongside collection details ([b410d76](https://github.com/thiagobraga/planner/commit/b410d7693523f6a096f12e17349bf3330793d60e))
* **collections:** keep the tree alongside collection details ([113b38b](https://github.com/thiagobraga/planner/commit/113b38bb45498d8bf8200fbec255f17951ffc796))


### Fixed

* **sync:** notify current collection members of source changes ([dbf553b](https://github.com/thiagobraga/planner/commit/dbf553bcf3c2f0ee3217ec8a9fc6c84e1491a57a))

## [0.27.2](https://github.com/thiagobraga/planner/compare/v0.27.1...v0.27.2) (2026-11-18)


### Fixed

* **tasks:** allow nesting across due dates in collection lists ([a8f5bfa](https://github.com/thiagobraga/planner/commit/a8f5bfaf553938e1a73fe7b95b23e4028ace372e))

## [0.27.1](https://github.com/thiagobraga/planner/compare/v0.27.0...v0.27.1) (2026-11-18)


### Changed

* **theme:** isolate --color-dot to the dot grid background ([a7e28d3](https://github.com/thiagobraga/planner/commit/a7e28d3da0dc3256172da04824dc54bcceaa5109))

## [0.27.0](https://github.com/thiagobraga/planner/compare/v0.26.0...v0.27.0) (2026-11-18)


### Added

* **mcp:** support task parent and status changes ([ee8c9d3](https://github.com/thiagobraga/planner/commit/ee8c9d3d874c87059d250ed88cfb1ada6fca81e0))
* **mcp:** support task parent and status changes ([cd79de3](https://github.com/thiagobraga/planner/commit/cd79de3df43509a455e50cd1aa4d2dcc6072658e))


### Fixed

* **mcp:** scope locked task reread to status changes ([5097a4b](https://github.com/thiagobraga/planner/commit/5097a4be5ee392e163befdc9253ff9ae31d5eb1b))

## [0.26.0](https://github.com/thiagobraga/planner/compare/v0.25.0...v0.26.0) (2026-11-18)


### Added

* **deploy:** add live database restore for rollback ([9746ce9](https://github.com/thiagobraga/planner/commit/9746ce933d0eebc950cb0642f41ebe54fb8d8ba9))
* **deploy:** backup, restore check and rollback ([4bf6795](https://github.com/thiagobraga/planner/commit/4bf679570e995dfff94b76bf157a17365e280adc))


### Fixed

* **deploy:** protect backups and restore targets ([0783de4](https://github.com/thiagobraga/planner/commit/0783de445f081a99549eab2c87711b6533b25ed0))
* **deploy:** retain fresh same-second dump ([4cf2148](https://github.com/thiagobraga/planner/commit/4cf2148a6f52915fc148fe67988ccdcc6758c78e))
* **deploy:** verify checksums on GNU and BusyBox ([8d563f1](https://github.com/thiagobraga/planner/commit/8d563f1a329edb5c0f1a606958b9cbd3b256eb2b))


### Changed

* **daily:** return collection and section names with daily tasks ([ee79f69](https://github.com/thiagobraga/planner/commit/ee79f696c516287c779cca2517d11fa198a0363d))

## [0.25.0](https://github.com/thiagobraga/planner/compare/v0.24.3...v0.25.0) (2026-11-18)


### Added

* **theme:** add theme color scales and palette reference ([c1ab013](https://github.com/thiagobraga/planner/commit/c1ab013d8c774d9e0ed5e8314f0acc84e5ab2d04))

## [0.24.3](https://github.com/thiagobraga/planner/compare/v0.24.2...v0.24.3) (2026-11-18)


### Changed

* **daily:** move task query to repository ([83f5d14](https://github.com/thiagobraga/planner/commit/83f5d148d83593d93fed8d5f6cdb8ed22910b8f2))

## [0.24.2](https://github.com/thiagobraga/planner/compare/v0.24.1...v0.24.2) (2026-11-16)


### Fixed

* **deps:** override minimatch to ^11.0.1 for dependabot alerts ([d3d9a5b](https://github.com/thiagobraga/planner/commit/d3d9a5b2791d55f6bfc46510bc58afeb533a183a))

## [0.24.1](https://github.com/thiagobraga/planner/compare/v0.24.0...v0.24.1) (2026-11-16)


### Fixed

* **tasks:** rename task lookup helpers to avoid CodeQL false positive ([647e183](https://github.com/thiagobraga/planner/commit/647e18368b3e3bb543030172fcac775e79d726fc))


### Changed

* clarify core module boundaries ([990b231](https://github.com/thiagobraga/planner/commit/990b2311647500c4c5c9e466bba0e5dba811f9d4))
* **collections:** extract breadcrumb, section, and task hooks ([3f5dfa6](https://github.com/thiagobraga/planner/commit/3f5dfa6d9512acd1b3f81a3c5f88b3b674d8f470))
* **daily:** extract sync, task actions, and overlay modules ([2c2e689](https://github.com/thiagobraga/planner/commit/2c2e689e715a0af85897799f51a863c86b969b76))
* **daily:** split useDailyTaskActions into create hook and mutation helpers ([8a2df5d](https://github.com/thiagobraga/planner/commit/8a2df5d7ebfc11f0455b30bccbe5d8ac1174b98c))
* extract collectionTree utils, SortableCollectionRow, and habit service types ([4be0c08](https://github.com/thiagobraga/planner/commit/4be0c08e02227ede2c6a37e088bf27ae0e761fac))
* **preferences:** use shared usePreferences hook across remaining consumers ([4a25a66](https://github.com/thiagobraga/planner/commit/4a25a665943dff1d581653355614bd639ea9a2b7))
* **tasks:** split move.ts into moveDestination, moveSubtree, and reorganize ([f459383](https://github.com/thiagobraga/planner/commit/f4593838a2a84cc1756f8a10c9234c12082d2f4c))
* **tasks:** split taskService into focused domain modules ([78a85b7](https://github.com/thiagobraga/planner/commit/78a85b7e33539e73bfb6d142a38faa4570bbffa6))

## [0.24.0](https://github.com/thiagobraga/planner/compare/v0.23.1...v0.24.0) (2026-11-16)


### Added

* **i18n:** migrate translation runtime to i18next ([ec37f5f](https://github.com/thiagobraga/planner/commit/ec37f5f413991f6ac58b57b5a2cc2c2850e7d584))


### Fixed

* **daily:** stop old daily links from losing the saved view ([0b16e00](https://github.com/thiagobraga/planner/commit/0b16e009624b1615697417a2e0e26c337ce1f4b9))

## [0.23.1](https://github.com/thiagobraga/planner/compare/v0.23.0...v0.23.1) (2026-11-16)


### Fixed

* **nav:** stop focusing topbar header on style menu close ([5d81834](https://github.com/thiagobraga/planner/commit/5d818345dd7082bf5e6b1606d24b0fc13c39f7dd))

## [0.23.0](https://github.com/thiagobraga/planner/compare/v0.22.0...v0.23.0) (2026-11-16)


### Added

* **habits:** full week timeline with navigation in the page toolbar ([7b32f6e](https://github.com/thiagobraga/planner/commit/7b32f6e2f8a7150aa60da984aed38269eb938f7f))
* **habits:** move week navigation and view switch into the page toolbar ([f5eb906](https://github.com/thiagobraga/planner/commit/f5eb906b9d5f63f2e48133fca49ef728ee6499d4))
* **habits:** show the whole week in the timeline without day paging ([3c159b2](https://github.com/thiagobraga/planner/commit/3c159b202c98e615a84d95f697f8fdc33ce3fd83))


### Changed

* **app:** extract collection and nav types to src/types/collections.ts ([8efa72d](https://github.com/thiagobraga/planner/commit/8efa72d024ea16cbd62f887924f715286e19be4a))
* **app:** extract habit domain types to src/types/habits.ts ([e5c77de](https://github.com/thiagobraga/planner/commit/e5c77dee7ad435b8096168f9312db0d88bf62c12))
* **app:** extract task domain types to src/types/task.ts ([e57099e](https://github.com/thiagobraga/planner/commit/e57099e8090bd09a032c97ec9bfee00edf2c81da))
* **app:** extract UI, widget, and board prop types ([957cd78](https://github.com/thiagobraga/planner/commit/957cd784417dd6335a7c042301dd6afe5bab4504))
* extract inline types into dedicated type files ([14bf042](https://github.com/thiagobraga/planner/commit/14bf0425c7958c8dfdef0b8f75d2dabdde14b01f))
* **habits:** split the timeline into focused modules ([a850b4b](https://github.com/thiagobraga/planner/commit/a850b4b142391fc8386df9958d77dbabc33c3813))


### Style

* **app:** drop stray blank lines left by type extraction ([5699509](https://github.com/thiagobraga/planner/commit/5699509649528f887f8d661297520c6de9e147d5))
* **app:** tidy merged habit imports ([fbadf6c](https://github.com/thiagobraga/planner/commit/fbadf6c7a5bea90ac0c71dbd7a9b7f29dd020a66))
* **habits:** give the name column one more cell on phones ([a1303ff](https://github.com/thiagobraga/planner/commit/a1303ff4805153d71abac54b30825302b3140690))

## [0.22.0](https://github.com/thiagobraga/planner/compare/v0.21.0...v0.22.0) (2026-11-14)


### Added

* **api:** add daily view, full width and merged board view preferences ([4e6a8bb](https://github.com/thiagobraga/planner/commit/4e6a8bb31eb0a7e8a0a0e7f3495aad03b7ae614a))
* **api:** let status boards include completed tasks ([7a032f9](https://github.com/thiagobraga/planner/commit/7a032f9a6b1061f57e4d357a41b1abdc2bb2ff58))
* **app:** add layout, style and range view model ([28c290a](https://github.com/thiagobraga/planner/commit/28c290a3a10d151180d8c60d41968a204b17dcf3))
* **app:** add page toolbar menus, date nav and mobile slot ([1d7a13e](https://github.com/thiagobraga/planner/commit/1d7a13e3c7884ac451ae6040b3610c135b034774))
* **app:** drive Daily from layout, style and range ([3b69abe](https://github.com/thiagobraga/planner/commit/3b69abedc10f452591122b2b4d8554fa9d472580))
* **app:** move collections, inbox and planner menu to the page toolbar ([face1a4](https://github.com/thiagobraga/planner/commit/face1a4cb1e1739c65b21140444da883c5dff441))
* **app:** page toolbar with layout, style and range ([0b873ef](https://github.com/thiagobraga/planner/commit/0b873efc7a4d1f8ebcacbafdb07dd28c3050444a))


### Fixed

* **app:** save preference changes in order ([3dca842](https://github.com/thiagobraga/planner/commit/3dca842f15a7d88ed11ffc9e23495476ecc60f6d))

## [0.21.0](https://github.com/thiagobraga/planner/compare/v0.20.0...v0.21.0) (2026-11-14)


### Added

* **app:** add /changelog page from root CHANGELOG.md ([17a2d9e](https://github.com/thiagobraga/planner/commit/17a2d9eb0872a3dbfec45861925929c9d62e75c6))
* **app:** add /changelog page from root CHANGELOG.md ([ee38d3a](https://github.com/thiagobraga/planner/commit/ee38d3a55af72162f975d284ef222415364f9f32))


### Fixed

* **ci:** resolve compact pt-br topbar collision and dynamic changelog assertions ([d2cbe69](https://github.com/thiagobraga/planner/commit/d2cbe69e10ab25186f429bbb87d3552f855dcd53))
* **nav:** keep tab icons steady across active and inactive states ([6f35612](https://github.com/thiagobraga/planner/commit/6f356122652ca5640b71805f28b3d36b9305754b))


### Style

* **changelog:** refine sticky release headers, bullets, and sha links ([2c512eb](https://github.com/thiagobraga/planner/commit/2c512ebff49585d2341ab2c58c3345d0dce1fbe8))

## [0.20.0](https://github.com/thiagobraga/planner/compare/v0.19.2...v0.20.0) (2026-11-14)


### Added

* **theme:** add nord light and dark presets ([aedc5d6](https://github.com/thiagobraga/planner/commit/aedc5d62105ef43b0468cd3ee7f3818165d06a7b))

## [0.19.2](https://github.com/thiagobraga/planner/compare/v0.19.1...v0.19.2) (2026-11-14)


### Fixed

* **tasks:** preserve collection task ordering ([f03fe7f](https://github.com/thiagobraga/planner/commit/f03fe7f39e7f3c71aea61451bdc0364754d57871))

## [0.19.1](https://github.com/thiagobraga/planner/compare/v0.19.0...v0.19.1) (2026-11-14)


### Fixed

* **nav:** make the inbox tab its own drop target on phones ([2671c1d](https://github.com/thiagobraga/planner/commit/2671c1d561f4676cf85a338fdcd1e6bfe7f2dc13))
* **nav:** make the inbox tab its own drop target on phones ([19580ba](https://github.com/thiagobraga/planner/commit/19580ba2fdf354a9987d258324315454267b6a33))

## [0.19.0](https://github.com/thiagobraga/planner/compare/v0.18.0...v0.19.0) (2026-11-14)


### Added

* **app:** match browser theme color to the nav bar ([4c11d65](https://github.com/thiagobraga/planner/commit/4c11d65650583f00453134dc29cbc6fdc7c8b91e))
* **app:** rename to BulletPlanner ([207897f](https://github.com/thiagobraga/planner/commit/207897f81b3269207a156f32ba2607a2ba373489))
* **nav:** let shift + right click open the browser menu ([f95933c](https://github.com/thiagobraga/planner/commit/f95933cb24276dff7be2ed36eca11c9552e9b17d))
* **nav:** mirror phone bottom bar as folder tabs ([8930663](https://github.com/thiagobraga/planner/commit/8930663c57cec550e753f9a6ca8d98f90b5d367f))
* **nav:** mirror phone bottom bar as folder tabs ([b6693c9](https://github.com/thiagobraga/planner/commit/b6693c93992323c3ece864c9c7bef6855130711f))


### Fixed

* **nav:** align phone bar with shared subgrid rows ([d3a0314](https://github.com/thiagobraga/planner/commit/d3a031496ec195279905f249e02b05514e0e1301))
* **nav:** align phone tab icons with the planner icon ([d17c997](https://github.com/thiagobraga/planner/commit/d17c997437039b832924e1cde328a963ff2063f8))
* **nav:** center planner icon on phone tab groups ([ec7f653](https://github.com/thiagobraga/planner/commit/ec7f653fc3f35955b7d3d9a2d46968ca69043752))
* **nav:** hang planner menu from the button's right edge ([835812b](https://github.com/thiagobraga/planner/commit/835812b2f4cce359ef19b4b246b026d28c547420))
* **nav:** open planner menu below the bar's bottom edge ([b10d68d](https://github.com/thiagobraga/planner/commit/b10d68d2d2de064fdad1042b83904c4922f17c83))
* **ui:** drop scroll overflow from context menu panels ([7419582](https://github.com/thiagobraga/planner/commit/741958261c7485d049b069a0e6637cfcc53005d0))


### Style

* **nav:** fix phone tab columns at 70px with 10.5px labels ([7e2fb3e](https://github.com/thiagobraga/planner/commit/7e2fb3e05b9a1ba3d9826eab97726ff62e2dd71e))
* **nav:** name nav styles by text position ([34105aa](https://github.com/thiagobraga/planner/commit/34105aa84c7378e53599f073fccc2ac162e5be68))
* **nav:** raise and enlarge the daily day number ([4851012](https://github.com/thiagobraga/planner/commit/485101224ac7aec1f66d7483f784738e7f5767fb))
* **nav:** set icon-above text to 10.5px on desktop ([e5acb85](https://github.com/thiagobraga/planner/commit/e5acb85b642436347d20fe266cbdfa0e359f198a))
* **nav:** set icon-above text to 11px on desktop ([55109d9](https://github.com/thiagobraga/planner/commit/55109d99a7dfb868ffa4aa9a002a536ca862f3c3))
* **nav:** space phone tabs from screen edges ([028048f](https://github.com/thiagobraga/planner/commit/028048f95431ae066a1723ed5cdcbab83b2302e7))
* **nav:** taller phone tabs without min-width ([45897e5](https://github.com/thiagobraga/planner/commit/45897e542bf5c5f464010418b8b5182a6bb6f16c))
* **nav:** tune icon-left text size and icon-above tab width ([93fd28d](https://github.com/thiagobraga/planner/commit/93fd28dbac34dc4529f0fab258db0b2605dfb88c))

## [0.18.0](https://github.com/thiagobraga/planner/compare/v0.17.1...v0.18.0) (2026-11-13)


### Added

* **layout:** center every page in one 680px column ([2469701](https://github.com/thiagobraga/planner/commit/2469701e6c8812fc2840b7deaf5bdfe70b2e4f1f))
* **nav:** center topbar row with folder tabs and one planner menu ([d40cf6a](https://github.com/thiagobraga/planner/commit/d40cf6a2ec8142cca6fe9c893dbf9a95baad199a))
* **nav:** centered 680px container and folder-tab topbar ([d7062ef](https://github.com/thiagobraga/planner/commit/d7062efd4eca3bd086098a789846cfe0c5091d1b))
* **nav:** use inbox tray and plain calendar day icons ([819e8fb](https://github.com/thiagobraga/planner/commit/819e8fbd2d78af0b375526cb5e647e98700a2fc5))

## [0.17.1](https://github.com/thiagobraga/planner/compare/v0.17.0...v0.17.1) (2026-11-12)


### Fixed

* **app:** keep the mobile bottom bar pinned to the viewport ([a45a8b6](https://github.com/thiagobraga/planner/commit/a45a8b64966b6954a134ce76a9d084bc65479ab1))
* **app:** keep the mobile bottom bar pinned to the viewport ([d54964b](https://github.com/thiagobraga/planner/commit/d54964b4cd51b1899c3af4b3f90b396d6e550a86))

## [0.17.0](https://github.com/thiagobraga/planner/compare/v0.16.2...v0.17.0) (2026-11-12)


### Added

* **nav:** bottom nav bar and planner menu on mobile ([fa03591](https://github.com/thiagobraga/planner/commit/fa03591159973a9d5a34ec5cb1ada15e5a8514a0))

## [0.16.2](https://github.com/thiagobraga/planner/compare/v0.16.1...v0.16.2) (2026-11-12)


### Fixed

* **ci:** install playwright ffmpeg for retry videos ([68d1e5e](https://github.com/thiagobraga/planner/commit/68d1e5e897dab6a7878b25e134f444008cb33053))


### Style

* **nav:** refine brand wordmark typography ([5c110e3](https://github.com/thiagobraga/planner/commit/5c110e3ba1eea0aad65ced6ab75a1e8d1d2ff773))
* **nav:** refine brand wordmark typography ([e4e1cbb](https://github.com/thiagobraga/planner/commit/e4e1cbb513b577dce2b54ecc8a6f8d9273f568bb))

## [0.16.1](https://github.com/thiagobraga/planner/compare/v0.16.0...v0.16.1) (2026-11-12)


### Fixed

* **tasks:** reparent children at downward drop target ([7c7863e](https://github.com/thiagobraga/planner/commit/7c7863e4863aac1ee8263c0bf957f9c24f413dde))

## [0.16.0](https://github.com/thiagobraga/planner/compare/v0.15.0...v0.16.0) (2026-11-12)


### Added

* add shared task menu and view triggers ([82ec35a](https://github.com/thiagobraga/planner/commit/82ec35a9c1a28c74517c780496e3cd185a4e8797))
* add task menu and collection stage workflows ([2eb4f57](https://github.com/thiagobraga/planner/commit/2eb4f57244ad9bccf7d1b17e990537a19e62b962))
* configure collection status routes ([7099e28](https://github.com/thiagobraga/planner/commit/7099e28436d636ea8962f40b20b623cc59a57243))


### Fixed

* align task menu with topbar indent menu after rebase ([3a3b006](https://github.com/thiagobraga/planner/commit/3a3b006271bc4bdd8f91d5445ef18517ee7448bb))
* renumber status transition migration to 051 ([c8548a2](https://github.com/thiagobraga/planner/commit/c8548a2b84ec9e9d9bf9ef039763795c9f5d09da))

## [0.15.0](https://github.com/thiagobraga/planner/compare/v0.14.1...v0.15.0) (2026-11-12)


### Added

* **nav:** replace sidebar with responsive topbar ([d7727b3](https://github.com/thiagobraga/planner/commit/d7727b342ffa9ea6b30ce7e3fde7ca5b7d64f548))
* **nav:** replace sidebar with responsive topbar ([9e18f95](https://github.com/thiagobraga/planner/commit/9e18f9598416a9059a8c78c00e069ea4c06c69eb))
* **nav:** show closed black book logo on light themes ([05b1aaf](https://github.com/thiagobraga/planner/commit/05b1aafb454c2dd88bca9300ece39d9439c705ce))
* **preferences:** persist navigation style across sessions ([fd6af5d](https://github.com/thiagobraga/planner/commit/fd6af5d7d0aa2f2cd440ac00062da6c13c526a12))


### Changed

* **app:** rename to Bullet Planner and drop bullet journal tagline ([22cb877](https://github.com/thiagobraga/planner/commit/22cb8777bbb787336a18433aba5c638c8692e6ab))

## [0.14.1](https://github.com/thiagobraga/planner/compare/v0.14.0...v0.14.1) (2026-11-07)


### Fixed

* **tasks:** persist indentation across list actions ([470f4a3](https://github.com/thiagobraga/planner/commit/470f4a3c17da890c72130d70a4bffd96edeac2e8))
* **tasks:** persist indentation across list actions ([89ce3cd](https://github.com/thiagobraga/planner/commit/89ce3cda53cdd3a88600a6e1a1f2a742d5b9f851))

## [0.14.0](https://github.com/thiagobraga/planner/compare/v0.13.0...v0.14.0) (2026-11-05)


### Added

* **app:** show level and parent in wasd debug card ([1628847](https://github.com/thiagobraga/planner/commit/162884708bb999feada921130d1fa4d2bd9ead85))
* **app:** show level and parent in wasd debug card ([bc2d0e6](https://github.com/thiagobraga/planner/commit/bc2d0e668e90ef141be0d1b4beb9c2a3ce88e25a))

## [0.13.0](https://github.com/thiagobraga/planner/compare/v0.12.2...v0.13.0) (2026-11-03)


### Added

* add privacy policy, terms of service, and account data export/deletion ([ef8d766](https://github.com/thiagobraga/planner/commit/ef8d766d705ab05b2f84eb107231987effd3f235))
* **api:** add account data export and cascading deletion endpoints ([73d445c](https://github.com/thiagobraga/planner/commit/73d445c46e2471634fc790d61148313f4e143a42))
* **app:** add account data export and deletion controls in settings ([4186b34](https://github.com/thiagobraga/planner/commit/4186b34972e74a72d856f8c80e9cf85e77b8f85e))
* **app:** add legal and account data types and localized content ([767600a](https://github.com/thiagobraga/planner/commit/767600a5730c914c2a07c6986a41945f21356a55))
* **app:** add public privacy and terms pages and auth legal links ([fd84683](https://github.com/thiagobraga/planner/commit/fd846832a149d495e41ad9d56264cfc2e142052d))


### Changed

* **app:** split legalContent into per-document locale modules ([fc013c9](https://github.com/thiagobraga/planner/commit/fc013c9054c389469f0ca12a48395d15452ddbae))
* **privacy:** extract legal print styles and export showCheckboxes preference ([6df473c](https://github.com/thiagobraga/planner/commit/6df473c43bb1aae63eb2200bbcc9caea6d68c295))

## [0.12.2](https://github.com/thiagobraga/planner/compare/v0.12.1...v0.12.2) (2026-10-30)


### Fixed

* **security:** resolve 32 code-scanning alert(s) via dependabatch ([10594f2](https://github.com/thiagobraga/planner/commit/10594f251754b31ab2fdeb978b1799a20e84549f))
* **security:** resolve 32 code-scanning alert(s) via dependabatch ([64cdeaf](https://github.com/thiagobraga/planner/commit/64cdeafebc1894dfd689868bc918489095d2eb13))

## [0.12.1](https://github.com/thiagobraga/planner/compare/v0.12.0...v0.12.1) (2026-10-28)


### Changed

* **app:** remove unused task types file ([19c8c2a](https://github.com/thiagobraga/planner/commit/19c8c2aca407a3beedd4fe9e99274866d3283a98))
* **app:** remove unused task types file ([05b06a9](https://github.com/thiagobraga/planner/commit/05b06a97dfc3ac603658cb6e2bd47a3f84118c0d))

## [0.12.0](https://github.com/thiagobraga/planner/compare/v0.11.1...v0.12.0) (2026-10-28)


### Added

* **app:** ui adjustments ([1516d3a](https://github.com/thiagobraga/planner/commit/1516d3a564389e67156995cf68d26c98a6975eb6))


### Fixed

* **app:** let settings header subtitle wrap ([4b14f9e](https://github.com/thiagobraga/planner/commit/4b14f9eb37960c451fe031a7a2def913f570182e))
* **app:** restore week selector trigger aria-label ([9cbd505](https://github.com/thiagobraga/planner/commit/9cbd505a35b962be995a63e85198ca2ce49c9edf))


### Style

* **site:** drop blob decorations from cta ([a617da0](https://github.com/thiagobraga/planner/commit/a617da087c6129059e5ce7e7fa078b812310f497))
* **site:** drop blob decorations from hero ([f46d53a](https://github.com/thiagobraga/planner/commit/f46d53a3d457e91cac7b56f9f93889c5b2fd0800))
* **site:** remove unused blob animation ([c0c7293](https://github.com/thiagobraga/planner/commit/c0c72935e42d8a4e1d383b01824a2b2f6dcd77e6))

## [0.11.1](https://github.com/thiagobraga/planner/compare/v0.11.0...v0.11.1) (2026-10-28)


### Fixed

* replace any with unknown in dropData type ([c3dc212](https://github.com/thiagobraga/planner/commit/c3dc2124fe60b5554ece9742072c52950d4934d2))


### Changed

* **app:** create dedicated type files for task domain (Milestone 2) ([3d23278](https://github.com/thiagobraga/planner/commit/3d23278f98da90e3965cad0315cfe027363870e1))

## [0.11.0](https://github.com/thiagobraga/planner/compare/v0.10.1...v0.11.0) (2026-10-25)


### Added

* **debug:** label debug values and show them after the task ([649dff6](https://github.com/thiagobraga/planner/commit/649dff68f4f42ce266e32ea5a93e78cd90486387))

## [0.10.1](https://github.com/thiagobraga/planner/compare/v0.10.0...v0.10.1) (2026-10-22)


### Fixed

* **ci:** limit trivy sarif severities ([1e4dd48](https://github.com/thiagobraga/planner/commit/1e4dd4853d64a24a1c4cdae2bdf12d0378d496c7))
* **ci:** limit trivy sarif severities so low findings do not fail scans ([62b0cc0](https://github.com/thiagobraga/planner/commit/62b0cc0c074427580c0c0e05c5454cc2ff9cc9e8))

## [0.10.0](https://github.com/thiagobraga/planner/compare/v0.9.0...v0.10.0) (2026-10-22)


### Added

* **app:** add dev label to sidebar for non-production environments ([9684a41](https://github.com/thiagobraga/planner/commit/9684a41755a278e7c533759358ed7f036c0ce822))
* **app:** add dev label to sidebar for non-production environments ([7d64950](https://github.com/thiagobraga/planner/commit/7d64950dc1e9dfc7d59d43c54653551c4cf1813e))

## [0.9.0](https://github.com/thiagobraga/planner/compare/v0.8.0...v0.9.0) (2026-10-20)


### Added

* wasd debug mode with task and habit debug cards ([c4bc198](https://github.com/thiagobraga/planner/commit/c4bc19830df9a20adc2f9124076b7a508c60f313))

## [0.8.0](https://github.com/thiagobraga/planner/compare/v0.7.1...v0.8.0) (2026-10-19)


### Added

* add Planner public landing page ([6916d6a](https://github.com/thiagobraga/planner/commit/6916d6a0c3e5f4f647b4ea9b945c971539925400))
* **site:** update desk mockup image ([f715dbd](https://github.com/thiagobraga/planner/commit/f715dbdd1a19f39d7a254631e2752b14a89bb3b9))
* **site:** use real app screenshots on device mockups ([c8814a9](https://github.com/thiagobraga/planner/commit/c8814a97f0a4abe272ac503aa592d79b3460715a))
* **site:** use the real Planner icon as favicon and logo ([661bc31](https://github.com/thiagobraga/planner/commit/661bc31dd4a63d495a1411850ec5386486b8edfc))


### Changed

* **site:** split App.tsx into section components ([fa78f11](https://github.com/thiagobraga/planner/commit/fa78f11e086e6c2637c1a564c0f58e96be9e4c2d))

## [0.7.1](https://github.com/thiagobraga/planner/compare/v0.7.0...v0.7.1) (2026-10-17)


### Fixed

* **app:** move habits today marker at midnight ([07ea349](https://github.com/thiagobraga/planner/commit/07ea3492a976fa94ea94a6a2641431592fe50590))
* **app:** move habits today marker at midnight ([3ef93dc](https://github.com/thiagobraga/planner/commit/3ef93dc3618246224b62811dd0fc7e9d3bd7d99e))

## [0.7.0](https://github.com/thiagobraga/planner/compare/v0.6.1...v0.7.0) (2026-10-17)


### Added

* **app:** show current app version on sidebar ([18b3fa4](https://github.com/thiagobraga/planner/commit/18b3fa472b7330b2a1012cff4aef67be658260bc))

## [0.6.1](https://github.com/thiagobraga/planner/compare/v0.6.0...v0.6.1) (2026-10-17)


### Changed

* **app:** move API contract types to src/types/api.ts ([45eb078](https://github.com/thiagobraga/planner/commit/45eb07825663c3a78fffcb3a7537fbb7a7c0d6c9))
* **app:** move AuthContext types to src/types/api.ts ([e5f3310](https://github.com/thiagobraga/planner/commit/e5f3310521c43eefa76476df74b1bafa012ae0ee))
* dedicated type files (M1 api contracts) ([31cc6cc](https://github.com/thiagobraga/planner/commit/31cc6cc7e948ea2b9e204d1775613c0d33fa7ff5))


### Style

* **app,api:** enforce spaces inside braces via object-curly-spacing ([c5bc079](https://github.com/thiagobraga/planner/commit/c5bc079388550fcde502bda783cf18215994e2a4))
* **app:** fix import spacing in M1 files ([ef852d4](https://github.com/thiagobraga/planner/commit/ef852d466e381e629d316601f1138b6e01c4b4be))

## [0.6.0](https://github.com/thiagobraga/planner/compare/v0.5.6...v0.6.0) (2026-10-16)


### Added

* redesign date picker with calendar, time, deadline and repeat ([5aa119e](https://github.com/thiagobraga/planner/commit/5aa119ed5a5ae74b3cd9cce7d32afd3585b35850))


### Fixed

* for pull request finding 'CodeQL / Superfluous trailing arguments' ([95591fc](https://github.com/thiagobraga/planner/commit/95591fcb1d51ff804ada3d7588c4b625e0a80f4d))

## [0.5.6](https://github.com/thiagobraga/planner/compare/v0.5.5...v0.5.6) (2026-10-16)


### Fixed

* release style commits ([7c74cd2](https://github.com/thiagobraga/planner/commit/7c74cd263ce8a92cdca7a9d0796c9114f91f6772))
* release style commits ([eced9e4](https://github.com/thiagobraga/planner/commit/eced9e43dbf776444838eb36e405956f4568d531))


### Style

* align habit and group names with new habit label ([adb90b2](https://github.com/thiagobraga/planner/commit/adb90b2db0579f8ad6c9b0ab5f90ade32fa3b8a5))

## [0.5.5](https://github.com/thiagobraga/planner/compare/v0.5.4...v0.5.5) (2026-10-16)


### Fixed

* **ci:** parse the release-please PR number in the shell ([1bb6dba](https://github.com/thiagobraga/planner/commit/1bb6dbacf84939244190ac04576a9dfe97828135))
* **ci:** parse the release-please PR number in the shell ([e8a499c](https://github.com/thiagobraga/planner/commit/e8a499cb438fa4b5db318e4712731892c983c1ad))

## [0.5.4](https://github.com/thiagobraga/planner/compare/v0.5.3...v0.5.4) (2026-10-16)


### Fixed

* **ci:** deploy after release when quality and security were skipped ([078ee01](https://github.com/thiagobraga/planner/commit/078ee01d8787fb6d90aea84239fa3113eb0ac296))
* **ci:** deploy after release when quality and security were skipped ([a2b3c79](https://github.com/thiagobraga/planner/commit/a2b3c79e7a3c756f41d6be4b474f8e948c51c364))

## [0.5.3](https://github.com/thiagobraga/planner/compare/v0.5.2...v0.5.3) (2026-10-16)


### Fixed

* **app:** make esbuild override follow direct dependency ([aa9cc2e](https://github.com/thiagobraga/planner/commit/aa9cc2ee867ed158d93799be9a03d2232380e5f0))
* **app:** make esbuild override follow direct dependency ([7410dbf](https://github.com/thiagobraga/planner/commit/7410dbf7e4cd3ef63bfd49c1568abbc33ddcaf9b))

## [0.5.2](https://github.com/thiagobraga/planner/compare/v0.5.1...v0.5.2) (2026-10-15)


### Fixed

* pin postgres to 16-alpine ([71b32f9](https://github.com/thiagobraga/planner/commit/71b32f9e5547741fdb28b31fa8ff8cc8cfb4460d))
* pin postgres to 16-alpine ([ee3299b](https://github.com/thiagobraga/planner/commit/ee3299b58ff918e366abbb618a676dcc38f98d20))

## [0.5.1](https://github.com/thiagobraga/planner/compare/v0.5.0...v0.5.1) (2026-10-15)


### Removed

* run playwright with 1 worker in CI ([1a7ff61](https://github.com/thiagobraga/planner/commit/1a7ff611848f7a8850dfaf71a82b82382c48eb2c))

## [0.5.0](https://github.com/thiagobraga/planner/compare/v0.4.2...v0.5.0) (2026-10-15)


### Added

* add sidebar collapse control ([a098b18](https://github.com/thiagobraga/planner/commit/a098b187ed6b53566ca46155a910ad91943715da))


### Fixed

* drop always-true collapsed check in collapsed sidebar toggle ([2d94de8](https://github.com/thiagobraga/planner/commit/2d94de80097706a14eafe17bbd887188eed700ee))

## [0.4.2](https://github.com/thiagobraga/planner/compare/v0.4.1...v0.4.2) (2026-10-14)


### Fixed

* **lint:** make unused variables an error ([a99dd1b](https://github.com/thiagobraga/planner/commit/a99dd1bbe3131a3db9706cb5cff32f51277651d3))

## [0.4.1](https://github.com/thiagobraga/planner/compare/v0.4.0...v0.4.1) (2026-10-14)


### Fixed

* **app:** clear lint warnings and unused Button import ([55e8027](https://github.com/thiagobraga/planner/commit/55e80278413c5846215d71777bc0e098246236f4))
* **deploy:** run router nginx as uid 101 ([9c28915](https://github.com/thiagobraga/planner/commit/9c2891509c3bed66f32661698bb693bd02cadbe7))
* **deploy:** run router nginx as uid 101 ([77db002](https://github.com/thiagobraga/planner/commit/77db0027014a45a76fb63f8c95ca21f9cfae0476))
* **deploy:** show curl errors when public verification fails ([242dd94](https://github.com/thiagobraga/planner/commit/242dd94869ecd304e9c5bbecac128b9beb831e33))
* **quick-add:** remove dim backdrop behind dialog ([6455b3d](https://github.com/thiagobraga/planner/commit/6455b3d9ee58b092be16cb46679df5738ce85fc1))
* remove Quick Add backdrop and make Esc unfocus add inputs ([71c2a3c](https://github.com/thiagobraga/planner/commit/71c2a3cafd4484f0436f1f878e559bba624728d5))
* **tasks:** Esc unfocuses add inputs and saves non-empty draft ([1322d89](https://github.com/thiagobraga/planner/commit/1322d89521a5ae3bb8a6a3fade71382bea9c5153))

## [0.4.0](https://github.com/thiagobraga/planner/compare/v0.3.1...v0.4.0) (2026-10-13)


### Added

* add blue green production deployment ([15b4415](https://github.com/thiagobraga/planner/commit/15b4415cff7a2a241ce05e63c5cb6e2df9a3eb42))


### Fixed

* initialize production networks before color startup ([ffbfcfc](https://github.com/thiagobraga/planner/commit/ffbfcfc273240bcd5248b54ae3df421531888b4e))

## [0.3.1](https://github.com/thiagobraga/planner/compare/v0.3.0...v0.3.1) (2026-10-13)


### Fixed

* **daily:** keep earlier days of the week visible in the list view ([2652c44](https://github.com/thiagobraga/planner/commit/2652c447cc104fda7ad181870a4588a7188e992b))
* **daily:** keep earlier days of the week visible in the list view ([3e90dac](https://github.com/thiagobraga/planner/commit/3e90dac2d3029ccf720ed56fb6d231a86e89aa8f))

## [0.3.0](https://github.com/thiagobraga/planner/compare/v0.2.0...v0.3.0) (2026-10-13)


### Added

* **ci:** explain release outcome in run summary ([a6bd4ab](https://github.com/thiagobraga/planner/commit/a6bd4ab3bda7f4f670b8f1269a35a182a048891d))


### Fixed

* **deploy:** tag latest only after the image passes the scan ([99d24dd](https://github.com/thiagobraga/planner/commit/99d24dd478faa99860a40ea7d070c76105e8b4f1))
* **docker:** install dependencies before copying source ([800f1d4](https://github.com/thiagobraga/planner/commit/800f1d4c3494829648428b06b052ab2a9a5cdbfa))


### Changed

* **ci:** number workflow files and draw real job dependencies ([acc6c46](https://github.com/thiagobraga/planner/commit/acc6c46f5e9664ac32b0a77866b54be838e192cd))

## [0.2.0](https://github.com/thiagobraga/planner/compare/v0.1.0...v0.2.0) (2026-10-12)


### Added

* add bordered variant to StripNavigator ([86a07f9](https://github.com/thiagobraga/planner/commit/86a07f9828f16f18205662e4f5b8c5a74be3aa80))
* add Collections sidebar navigation link ([0afe8cd](https://github.com/thiagobraga/planner/commit/0afe8cd3f8669390153887d45403f5bb75b3fa74))
* add Collections sidebar navigation link ([5494ca7](https://github.com/thiagobraga/planner/commit/5494ca75acfd29f147bad322c299d245d69cf2e1))
* add event task support ([a32f90c](https://github.com/thiagobraga/planner/commit/a32f90cf28c505e75e4a7dd3e9f58ebc3b53a97c))
* add WeekSelector with calendar dropdown and today button ([a36e94e](https://github.com/thiagobraga/planner/commit/a36e94e237d59d715fedca7c51877a6c59f4c487))
* **admin:** add feature comparison table page ([6e662a0](https://github.com/thiagobraga/planner/commit/6e662a07f567d6c7457278529b66d19c7cb171b1))
* **admin:** add feature comparison table page ([c7549eb](https://github.com/thiagobraga/planner/commit/c7549eb46faf45249c4bb47f54b7cd4db180c52d))
* **api:** accept bearer API tokens in auth middleware ([9368d09](https://github.com/thiagobraga/planner/commit/9368d09a7e6340b84ae458fdc8800270b97d895c))
* **api:** accept dark and system background preferences ([56df803](https://github.com/thiagobraga/planner/commit/56df80350205a5191dd719e258fcc21fa6965c97))
* **api:** accept OAuth access tokens on the MCP endpoint only ([3a028fa](https://github.com/thiagobraga/planner/commit/3a028fa1a672c9cfb886e876865feadd9905c523))
* **api:** add 'event' task type ([a78723a](https://github.com/thiagobraga/planner/commit/a78723ae4874bfc435a1d81b7535153f99ea5c00))
* **api:** add /api-tokens routes and enforce token scope ([6252cf3](https://github.com/thiagobraga/planner/commit/6252cf37a972aa735f676c7d05180fac70664371))
* **api:** add agentChangeNotices preference ([17ce2a2](https://github.com/thiagobraga/planner/commit/17ce2a23cb5604ad999a535482372f2f49aea8ff))
* **api:** add consent and connected-app routes with revocation hooks ([b930fcc](https://github.com/thiagobraga/planner/commit/b930fcc0ca6c56d31ea0d433b59e55a90b52b7aa))
* **api:** add dailyService returning one range of days plus overdue ([71e7f00](https://github.com/thiagobraga/planner/commit/71e7f0006988cffb0de9cb4921c8a700df77f72a))
* **api:** add GET /daily/:from/:to route ([99b054d](https://github.com/thiagobraga/planner/commit/99b054d05b012f23c03a902741cb12f1da9ae73d))
* **api:** add MCP formatting and name/date resolution helpers ([6b76302](https://github.com/thiagobraga/planner/commit/6b763024df7bc23cf763842a9019e4b2de332728))
* **api:** add OAuth grant storage for hosted MCP clients ([563f4ac](https://github.com/thiagobraga/planner/commit/563f4acf12f79f5541719cac00d61a1440737363))
* **api:** add personal API token storage and service ([4805b15](https://github.com/thiagobraga/planner/commit/4805b1539b75b43fca233112e51b1eba9f6c794e))
* **api:** add Planner MCP server with task, view and habit tools ([b2aac5e](https://github.com/thiagobraga/planner/commit/b2aac5eb563ddb0395f5f39d6c9c369adb226022))
* **api:** attribute activity to tokens and log task creates and edits ([faa9e13](https://github.com/thiagobraga/planner/commit/faa9e13a9f6f79163c7e42c19f2ae2dfaba46ff8))
* **api:** filter activity by token or by any agent ([a67164e](https://github.com/thiagobraga/planner/commit/a67164eca913353138dc896121a9db8398f152a5))
* **api:** push version announcements over Socket.IO ([723e5d9](https://github.com/thiagobraga/planner/commit/723e5d9b932f8fc49f34cbf847a527536826e4f5))
* **api:** rename hideOldNotes preference to showNotes with all-notes semantics ([d0deeda](https://github.com/thiagobraga/planner/commit/d0deedaaba8d206d3037f2d0965fe0a984244051))
* **api:** revoke API tokens on disable, admin revoke and password reset ([3053240](https://github.com/thiagobraga/planner/commit/3053240bb7f737d61f7ac94ca9a84c369a1e3e5f))
* **api:** serve MCP over stateless Streamable HTTP at /api/v1/mcp ([f6b96d0](https://github.com/thiagobraga/planner/commit/f6b96d009decdafdff26b9668dd3a9722311251b))
* **api:** serve OAuth 2.1 endpoints and discovery for MCP ([bb46bc2](https://github.com/thiagobraga/planner/commit/bb46bc23f1ab03fee70ffd401920c1e6243fc0e6))
* **api:** store and expose task due time, deadline and duration ([7ac987d](https://github.com/thiagobraga/planner/commit/7ac987dc55b209387bfb55be180fc25f9b3a745c))
* **api:** track the acting API token per request ([92e5d63](https://github.com/thiagobraga/planner/commit/92e5d63fe2253616bf6b1544ecedfb3171614ee3))
* **api:** validate task time, deadline and duration input ([9537a5d](https://github.com/thiagobraga/planner/commit/9537a5d203a3b5c9840d4a852f8a54d87aba272b))
* **app:** add a Theme section to the header menu, after Show ([4985a5c](https://github.com/thiagobraga/planner/commit/4985a5c16b1fb45c77afde4af5a4dcad65736169))
* **app:** add API token client calls ([6cf13af](https://github.com/thiagobraga/planner/commit/6cf13affac5817003c795e35db016be1d68ed26e))
* **app:** add Connect an AI agent panel to Integrations ([9772349](https://github.com/thiagobraga/planner/commit/9772349da9968ee21160c3e0ba9bd348811750fd))
* **app:** add EditableText single-line contenteditable field ([a7a3c31](https://github.com/thiagobraga/planner/commit/a7a3c31d3884c88de4b69775dc63ecdb8350ba2e))
* **app:** add fetchDaily, useDailyTasks and dailyRange ([6762934](https://github.com/thiagobraga/planner/commit/67629341e2a5083de7107d06e6712e87fed249ee))
* **app:** add mobile bottom bar navigation ([6f785fc](https://github.com/thiagobraga/planner/commit/6f785fc5d7ec3b58ad00faf8f54ae8f8dd77a000))
* **app:** add OAuth consent page for MCP clients ([d50b33e](https://github.com/thiagobraga/planner/commit/d50b33efbd4d93c4026a6119c265de0e305a6685))
* **app:** add schedule fields to task API types ([c707efb](https://github.com/thiagobraga/planner/commit/c707efbcb42f9955f710c7ae220390e292d1b9e5))
* **app:** add Settings &gt; Integrations tab with API tokens ([946595b](https://github.com/thiagobraga/planner/commit/946595bbfc5d02661c781fdedbf94b2c5517cc92))
* **app:** add viewSwitcher slot to Toolbar and shrink hamburger to 24px ([1a66927](https://github.com/thiagobraga/planner/commit/1a669273b1939884bffedf871e25feb7f5001e6d))
* **app:** add ViewSwitcher with four persistent view buttons ([8df53a7](https://github.com/thiagobraga/planner/commit/8df53a7aa2f1ffbe70059e8e163a948c039245d3))
* **app:** announce agent changes live when opted in ([8a24d70](https://github.com/thiagobraga/planner/commit/8a24d70034b9ec8bd997db19ae9ccde8806262e7))
* **app:** complete event support and restore Inbox cache ([b20d996](https://github.com/thiagobraga/planner/commit/b20d996b7f5b589d5a0043f4bf3a8dcda80d7144))
* **app:** edit due time, deadline and duration in task detail ([b55971d](https://github.com/thiagobraga/planner/commit/b55971d015f5f2879b578afbea61ed91725d6246))
* **app:** group past days under Migrate and restyle week selector ([dee022a](https://github.com/thiagobraga/planner/commit/dee022a8ac204ae75bf84039830b1978ba6793c9))
* **app:** link favicon, apple-touch-icon and iOS launch images in index.html ([9f8f45a](https://github.com/thiagobraga/planner/commit/9f8f45a9f4d8b715c16ddc1aee595058f0379c97))
* **app:** list and disconnect connected apps in Integrations ([96cd45e](https://github.com/thiagobraga/planner/commit/96cd45e5009a66c2138d3c37d91fc0cc801c0e16))
* **app:** list new any and maskable icons in web manifests ([b716be4](https://github.com/thiagobraga/planner/commit/b716be4737b519999aa2d12139a7e1bf025ef428))
* **app:** listen for pushed version instead of polling ([e070a3a](https://github.com/thiagobraga/planner/commit/e070a3a5a33aa9e156334f1bef8dc5a2ec469803))
* **app:** match kanban list task entry to list view ([08cfbe0](https://github.com/thiagobraga/planner/commit/08cfbe075fd7c620ad43f2941227ba75cb503815))
* **app:** move theme tokens to html data-theme and add the dark palette ([9372138](https://github.com/thiagobraga/planner/commit/9372138b3b33ab0fb084fca4108db84c617dcc8e))
* **app:** move Today button beside the week and month selectors ([b1902e4](https://github.com/thiagobraga/planner/commit/b1902e4e451aa8dd8b2296fa146bd1e755ecf1c0))
* **app:** move view switching out of the header menu on Daily, Inbox and Collections ([64b275a](https://github.com/thiagobraga/planner/commit/64b275a762d7fb7a40d176374bb10b6a5bff366c))
* **app:** offer dark and automatic themes in Settings ([bd00b78](https://github.com/thiagobraga/planner/commit/bd00b7836d4e0c5a70acfdde102c52c0495ade23))
* **app:** order Daily list today first, then upcoming, then past ([78feed7](https://github.com/thiagobraga/planner/commit/78feed7793b9587b1b080c566e7cca928142230b))
* **app:** recognize "todo dia N" as monthly recurrence in quick add ([9a970ea](https://github.com/thiagobraga/planner/commit/9a970ea12ec8d74789c11fb00b724f42b9c50b78))
* **app:** replace app artwork with spiral notebook icons, logos and iOS launch images ([4a0b0f5](https://github.com/thiagobraga/planner/commit/4a0b0f590710c493c888d8db05579959e0fcb1bc))
* **app:** resolve background preference into a theme, following the OS for system ([00533e1](https://github.com/thiagobraga/planner/commit/00533e13eabd51926a53f0963190cbb2a48eccd4))
* **app:** return to a same-origin ?next= path after login ([029886c](https://github.com/thiagobraga/planner/commit/029886c255b4587e4ecf0d5de99f0b915a4955d3))
* **app:** route Daily by view and load it with one range request ([1e5b078](https://github.com/thiagobraga/planner/commit/1e5b078f84ed06f8e2bdf143ba5c80b8b87939aa))
* **app:** set date, time, deadline and duration from task menu ([e41a0d4](https://github.com/thiagobraga/planner/commit/e41a0d4b66eb9fbc60aaefcde9f1be2fb0468450))
* **app:** show agent activity per token and across tokens ([2087cbe](https://github.com/thiagobraga/planner/commit/2087cbe62e851b51b28416c98df1691dca377107))
* **app:** show due time, deadline and duration on task rows ([95a9cb0](https://github.com/thiagobraga/planner/commit/95a9cb01c9996b47bc2e20b54ed0c148ef00c7c2))
* **app:** show label chips in list views ([3fb179b](https://github.com/thiagobraga/planner/commit/3fb179ba8f2e4eb804ff02e0f1ff62371b688a3e))
* **app:** show Today button in Habits header and lighten its text ([5863548](https://github.com/thiagobraga/planner/commit/586354883e0efa5152b19e15edee9744adeb538e))
* **app:** support inline panels in ContextMenu ([71147dc](https://github.com/thiagobraga/planner/commit/71147dc181f598fd0aecbde29091412c16199bfa))
* **app:** swap manifest and title by hostname for dev vs prod ([50378bf](https://github.com/thiagobraga/planner/commit/50378bfc065298463f5bcbba4b1ba84f3c1422c3))
* **app:** use new retina logos in sidebar and auth screens ([6477406](https://github.com/thiagobraga/planner/commit/64774061a01bff508465d2cd1c4f66ac0560d412))
* **app:** week selector on Daily list and Today button on every view ([39cedf9](https://github.com/thiagobraga/planner/commit/39cedf910def75b68bc2d3d07c550852f2606dd7))
* **app:** week selector on Daily list and Today button on every view ([eab4777](https://github.com/thiagobraga/planner/commit/eab47772f05e502ccf0bede5c5dc039a472164ee))
* **app:** wire showNotes preference across Inbox, Daily, Collections, Settings ([665427e](https://github.com/thiagobraga/planner/commit/665427e77f81606b9f2d3590b6cf3146307b98e1))
* **board:** add kanban-list presentation for Inbox and Collections boards ([59d9d6e](https://github.com/thiagobraga/planner/commit/59d9d6e988c46b2329a7adc48367d24b8b582a31))
* **board:** place no-section column last and center header dot in grid cell ([e475714](https://github.com/thiagobraga/planner/commit/e4757142838992d9a0fa202c8c43f99d1de6942a))
* **board:** show Migrate column again and fix last-column scroll on mobile ([cfe94da](https://github.com/thiagobraga/planner/commit/cfe94da60d4e7b3228a0aaa543ad22aaeedd3458))
* **board:** show Migrate column again on the Daily kanban ([41d2a0a](https://github.com/thiagobraga/planner/commit/41d2a0acc4f75b0df1b385a123abdd8516116bf9))
* **compose:** add app/api healthchecks and poll for readiness in tasks.sh ([67abb2f](https://github.com/thiagobraga/planner/commit/67abb2f4dcb20904d598f7263578c18cb24ec7c2))
* **daily:** add week-kanban view with drag-to-reschedule ([05801b8](https://github.com/thiagobraga/planner/commit/05801b81010de69f74c1eaf31ef7a982e9a90e88))
* **daily:** center today column in kanban view on load ([76e1eb3](https://github.com/thiagobraga/planner/commit/76e1eb3e91c1253769459ee13cb212834adbfc35))
* **daily:** center today column in kanban view on load ([d9e799b](https://github.com/thiagobraga/planner/commit/d9e799b9c774302fd57216c1ba9e020dafafd151))
* dark theme (Night Journal) with Settings and header-menu switcher ([29f1f5b](https://github.com/thiagobraga/planner/commit/29f1f5bd729d3c39796d90612c1356ac3b43044d))
* **db:** add task deadline and duration columns ([384aa9c](https://github.com/thiagobraga/planner/commit/384aa9cdd981e22368cc53bc8ceab53350de4fe3))
* dynamic daily calendar icon + rollover fix ([80ebe83](https://github.com/thiagobraga/planner/commit/80ebe834c668f7c3d9ea83b17dac8e75abe4b0bd))
* **habits:** add archive option for habits, sub-habits, and groups ([9f51228](https://github.com/thiagobraga/planner/commit/9f51228784a88ae4fa08c359b421d52d588a5229))
* **habits:** switch timeline to week-anchored navigation ([4dddc76](https://github.com/thiagobraga/planner/commit/4dddc762d4feffdab7c6ba7b7fff574803bcf496))
* **i18n:** relabel notes visibility strings as Exibir notas / Show notes ([fa577ba](https://github.com/thiagobraga/planner/commit/fa577ba9ea732d7403f87655ec333af736181484))
* **monthly:** implement reusable MonthlyView component ([f444138](https://github.com/thiagobraga/planner/commit/f44413825e6529806854107a44ec662f7c18ddeb))
* **monthly:** refactor monthly page into reusable view mode ([7555cd0](https://github.com/thiagobraga/planner/commit/7555cd0927ddc67fbe6cd7bdc5c4c726ea57eee1))
* new app icons and iOS/Android splash screens ([94c1aec](https://github.com/thiagobraga/planner/commit/94c1aeca9092f444b2a10f8be19dcca8204fec76))
* push-based app version check over Socket.IO ([f4a773a](https://github.com/thiagobraga/planner/commit/f4a773a9071d5d66690b2503500970d3e06de58e))
* rename hideOldNotes preference to showNotes (all notes) ([8e445b6](https://github.com/thiagobraga/planner/commit/8e445b60cedd95a293774f9abeb4d01d656c1cdc))
* restore page header subtitle rendering ([2427653](https://github.com/thiagobraga/planner/commit/2427653b414a7863de461cd6c60fb57e356a99a3))
* **sections:** show new section button only on hover ([a6b3be9](https://github.com/thiagobraga/planner/commit/a6b3be9bc7030fbdf91480a55f9623ea3be7f03d))
* **sections:** show new section button only on hover ([8dcdf1a](https://github.com/thiagobraga/planner/commit/8dcdf1aa00c7e4de3aa630dc0397a1cd17f3ec17))
* semver releases, tags and changelog ([58e61ee](https://github.com/thiagobraga/planner/commit/58e61ee95481815d93bf2257cc2f111f00168dbd))
* **sidebar:** show today's date on Daily nav icon ([1aa19fc](https://github.com/thiagobraga/planner/commit/1aa19fc916cf73d1eff43026719d5e59f439037f))
* snap daily kanban to one day column per touch swipe ([8906e84](https://github.com/thiagobraga/planner/commit/8906e84bcfd612f87b1c9c0f43ece19d915c357e))
* snap daily kanban to one day column per touch swipe ([f1d6fba](https://github.com/thiagobraga/planner/commit/f1d6fba87c0566b325188988e81b5604d9738572))
* **styleguide:** add Button Group section ([784c482](https://github.com/thiagobraga/planner/commit/784c482dd548d65585d9663bb32c54ae2ca29075))
* task due time, deadline and duration ([c76894f](https://github.com/thiagobraga/planner/commit/c76894f72d34a737837206f9ff5466562b22c9b9))
* **toolbar:** collapse header controls into a hamburger dropdown panel ([07f554e](https://github.com/thiagobraga/planner/commit/07f554e407f4b1a9b43e5e90c1934f69bd5ed04e))
* **ui:** add calendar mode to ViewToolbar and BoardToolbar ([eb424aa](https://github.com/thiagobraga/planner/commit/eb424aae5460d8423c3dc2b2b771576a702d4e65))
* unified Daily range endpoint and /daily/&lt;view&gt; routes ([bb4c6cc](https://github.com/thiagobraga/planner/commit/bb4c6ccbbd9d7f6de01b04bdcd390e790e082916))
* update week selector ([77b09fa](https://github.com/thiagobraga/planner/commit/77b09fa1f2d402eb44b40ee2ffe93cad284886f1))
* use Daily week selector on Habits and polish timeline ([15179f8](https://github.com/thiagobraga/planner/commit/15179f8ab6a69f0b87347572f529a01ecbf49e23))
* use WeekSelector in the daily week board ([4edbf6d](https://github.com/thiagobraga/planner/commit/4edbf6d627cac4bd3ab0ec1c392631abe33cf08a))
* **views:** integrate calendar view mode into Daily, Inbox, and Collections ([292960a](https://github.com/thiagobraga/planner/commit/292960a16eb79435b52e1ec30045ec9ee1f3386f))
* week selector with calendar dropdown ([fcde617](https://github.com/thiagobraga/planner/commit/fcde617f9991f9fb6715b80ab358b0d05dda5377))


### Fixed

* **admin:** constrain comparison table types and import Fragment ([41127cb](https://github.com/thiagobraga/planner/commit/41127cbc1f370b7ac8a261a090c411b373c8df6b))
* **admin:** resolve lint warning in AdminComparePage ([ae3e4d3](https://github.com/thiagobraga/planner/commit/ae3e4d35e499be20a9de47248185a25f2f64d248))
* **api:** bump engine.io and ip-address to patched versions ([928077d](https://github.com/thiagobraga/planner/commit/928077d6aadc0090f8775702ec0cfd0489edb8b5))
* **api:** only fall back to live titles of tasks the caller can see ([bdd8da2](https://github.com/thiagobraga/planner/commit/bdd8da26df1fe035b93c1b0c02bd7cdad12f1ffb))
* **api:** return JSON from token revoke ([d6ce33b](https://github.com/thiagobraga/planner/commit/d6ce33b3692fa8b8e5029926f7bf130b704ce206))
* **api:** scope collection name uniqueness to parent level ([8a4b4bd](https://github.com/thiagobraga/planner/commit/8a4b4bd3341a39bc4981b43ac362be8f1761a74f))
* **api:** suppress CodeQL password-hash false positive on token hashing ([ad7d14e](https://github.com/thiagobraga/planner/commit/ad7d14ebe11e368d4ae32c875a4dc360e82faa29))
* **app:** add quick tasks to current collection without blur ([465ccbd](https://github.com/thiagobraga/planner/commit/465ccbd6f677091eef3ef4b187fc5fe0d8384a7e))
* **app:** bump brace-expansion, fast-uri to patched versions ([77ddf11](https://github.com/thiagobraga/planner/commit/77ddf11023205bb96f04887a63d310166dd67ae2))
* **app:** bump js-yaml to patch high-severity CVE ([1595962](https://github.com/thiagobraga/planner/commit/1595962d1194de738bf9ec4a8496323321729879))
* **app:** drop vulnerable sprintf-js from the coverage toolchain ([a083cf1](https://github.com/thiagobraga/planner/commit/a083cf1411023996d3a2becca83b8c3dd57bfbed))
* **app:** drop vulnerable sprintf-js from the coverage toolchain ([83b23dd](https://github.com/thiagobraga/planner/commit/83b23ddccab1ae49f809cfa93254f6d80dc38b1e))
* **app:** edit task titles in a contenteditable field ([fba3502](https://github.com/thiagobraga/planner/commit/fba3502ce0f516ffcc09bf3436d5d0719aada212))
* **app:** exclude completed tasks from Migrate section in Daily views ([98faecc](https://github.com/thiagobraga/planner/commit/98faeccaf5528785fe6155c0e1f77591868f2ca8))
* **app:** inject manifest link without document.write ([1a0b1ef](https://github.com/thiagobraga/planner/commit/1a0b1efe2e4bc2edec3ec36a4945e0efff2a4d63))
* **app:** open the Daily week and month in the preferred time zone ([c8de0ad](https://github.com/thiagobraga/planner/commit/c8de0ad616c39b5729d186692d6ef73b0b52c2fe))
* **app:** opt task inputs out of browser autofill ([5df9ead](https://github.com/thiagobraga/planner/commit/5df9ead4ee43065d76db4cc1fcf499c0b24ed69a))
* **app:** opt task inputs out of browser autofill ([14bbd78](https://github.com/thiagobraga/planner/commit/14bbd78b85a75f734cab43753184db67237c813d))
* **app:** pin typescript to ^6.0.3 supported by typescript-eslint ([11da568](https://github.com/thiagobraga/planner/commit/11da56849af0b1b2b62937ce08308f0e7ad68caf))
* **app:** quick add to current collection without backdrop blur ([89f8b04](https://github.com/thiagobraga/planner/commit/89f8b0446bd1d63e6cceed4b4447bd917a18e6f8))
* **app:** remove unused variables flagged by code scanning ([e379a2e](https://github.com/thiagobraga/planner/commit/e379a2e08e18772e7e4bab6ba8f50714810aa8ab))
* **app:** resolve CodeQL note alerts ([0b31eb2](https://github.com/thiagobraga/planner/commit/0b31eb267b29517fbb68be5a42076ec94737d25e))
* **app:** resolve styleguide TS errors and stale test assertions ([d3444c9](https://github.com/thiagobraga/planner/commit/d3444c93010662b2729c58274b9225c42a5d3c35))
* **app:** restore page header subtitles ([9350845](https://github.com/thiagobraga/planner/commit/935084507778c28a964bd86e555b82595fb842d5))
* **app:** stop duplicating Collections in mobile bottom bar ([6f7d2de](https://github.com/thiagobraga/planner/commit/6f7d2de47c370fa303946e4e293c6ff075a20d6c))
* **app:** stop duplicating Collections in mobile bottom bar ([8c0acf6](https://github.com/thiagobraga/planner/commit/8c0acf69bcf2b1de436c0c0ff5c4e91ee305ae12))
* **app:** type and edit tasks in contenteditable fields ([22fd8a0](https://github.com/thiagobraga/planner/commit/22fd8a05d6a27b8654d1a3dc176a6d32528aab78))
* **app:** type new tasks in contenteditable fields and save on blur ([dda0d8c](https://github.com/thiagobraga/planner/commit/dda0d8cc5da11ac857676180878e2f91de4d3f07))
* **board:** let last daily column scroll to left edge on narrow screens ([d09d67b](https://github.com/thiagobraga/planner/commit/d09d67b24cff92c6c3894f6166b715038b5fcceb))
* **board:** preserve calendar view with board presentations ([d48438d](https://github.com/thiagobraga/planner/commit/d48438dffdb939af0a2c1db82cb2ddb25d4d6ef1))
* **board:** snap card height to 24px grid, restyle checklist rows ([0003eb4](https://github.com/thiagobraga/planner/commit/0003eb45103c222e33d2871d06b77002e4cc2c23))
* **board:** snap kanban column header and list rows to 24px grid ([74d9558](https://github.com/thiagobraga/planner/commit/74d9558aaab3a2a776de442768d38022e5bb3050))
* **css:** remove stale padding-left/gradient on .page-header-toolbar ([df3d1a3](https://github.com/thiagobraga/planner/commit/df3d1a39d936f05cd28e8872aec5956a6cafaef2))
* cut Daily board request fan-out, survive 429 on /auth/me, hide Migrate column ([6ba141e](https://github.com/thiagobraga/planner/commit/6ba141eca6e409558afee19f84daad77a808745c))
* **daily:** align today column to the left edge in kanban view ([7e7816b](https://github.com/thiagobraga/planner/commit/7e7816bc893506354d709c501d34dfd09afe40eb))
* **daily:** align today column to the left edge in kanban view ([6034e51](https://github.com/thiagobraga/planner/commit/6034e51c12e8cc501571f7d9a051acbc09be6d8f))
* **daily:** refresh todayKey at midnight so Add task row returns ([5ee79d6](https://github.com/thiagobraga/planner/commit/5ee79d6c7ba009c760ad519708ce107c93f926d0))
* **deps:** bump proxy-addr and source-map-js for new CVEs ([ca8b9e0](https://github.com/thiagobraga/planner/commit/ca8b9e0e40e4b45cde5cc3eebd108ff0af663ea0))
* **deps:** resolve dependabot vulnerabilities (fast-uri, qs, vitest/mocker) ([34ad875](https://github.com/thiagobraga/planner/commit/34ad875e7407a5a75db3260dc93fb3e2beb19c5a))
* **deps:** resolve dependabot vulnerabilities (fast-uri, qs, vitest/mocker) ([a6fffe6](https://github.com/thiagobraga/planner/commit/a6fffe6ab5d1576dc9393aff2ee32c3f0e059b28))
* **docker:** patch OS-level HIGH vulnerabilities in production images ([564d830](https://github.com/thiagobraga/planner/commit/564d830ce81faf85e5f7203129640cd78ce8b5a3))
* **docker:** re-run apk upgrade on every CI image build ([ac9c309](https://github.com/thiagobraga/planner/commit/ac9c309f0109949cc3884561caf2b91b7257253d))
* **e2e:** auto-detect Docker environment and use localhost for tests ([5b64e71](https://github.com/thiagobraga/planner/commit/5b64e71915c25e912781c47853c4c05d767fdfb5))
* expose scheduled tasks for Daily week ranges ([dae89fd](https://github.com/thiagobraga/planner/commit/dae89fde08e61d4fc971ae393746eaa7f669eb81))
* **habits:** archive cascade to children when parent archived ([f2bf092](https://github.com/thiagobraga/planner/commit/f2bf0926589f9924bc5e56eff0e59cf8afb6e612))
* **habits:** cascade archive to member habits when group archived ([0aca63c](https://github.com/thiagobraga/planner/commit/0aca63cea34cfb73905710081ca30b012b66c864))
* hide due date on Daily kanban day column cards ([3b9ccc6](https://github.com/thiagobraga/planner/commit/3b9ccc64054a6556d3384d91331e056f4ec13918))
* keep no-section column pinned last after kanban reorder ([cb14c33](https://github.com/thiagobraga/planner/commit/cb14c3356dc89ee01f581d5552a237a9d0a5fe4d))
* keep no-section column pinned last after kanban reorder ([bdfa77c](https://github.com/thiagobraga/planner/commit/bdfa77c70a008887d75499e7c6994d85cb725d0d))
* load Daily board tasks for the visible week ([728be6c](https://github.com/thiagobraga/planner/commit/728be6c2d0655943abf0cea0081b146c5615c041))
* load Daily board through the same request as the list view ([ec5fae6](https://github.com/thiagobraga/planner/commit/ec5fae6c0251258a13d898cf57a4c2bd6cb6db9e))
* normalize negative zero in hslToRgb channel output ([8ee8551](https://github.com/thiagobraga/planner/commit/8ee8551de0dd5fba3559ba799215a046debebea6))
* reduce Daily board request fan-out, survive 429 on /auth/me, hide Migrate ([66e3e35](https://github.com/thiagobraga/planner/commit/66e3e35d0eac763d336f501c6ea1150fbc8286c1))
* remove remaining lint warnings ([4cd37ae](https://github.com/thiagobraga/planner/commit/4cd37ae215c5b451ea47cda75b2ca1e049fdf3ae))
* remove unused habit archive lookup ([bb54e11](https://github.com/thiagobraga/planner/commit/bb54e11db81829be46cbce3f21762fd515f27246))
* restore proper type inference for ContextMenuItem arrays ([46919de](https://github.com/thiagobraga/planner/commit/46919deee08d0e26bd55476a5df07ff367bab40d))
* show bottom bar up to 640px ([f153ae5](https://github.com/thiagobraga/planner/commit/f153ae5c9de5aae74884847d63fd6c8b336a7b8b))
* treat widths up to 640px as mobile for bottom bar and habit labels ([a722127](https://github.com/thiagobraga/planner/commit/a7221273a234ce1e440288578b89061d576bc033))
* **ui:** collapse doubled border seam between ButtonGroup segments ([acd179b](https://github.com/thiagobraga/planner/commit/acd179ba97f62ab0da96a544ebcf74f1316bfa31))
* **ui:** restore caret visibility on context menus ([1f79ba6](https://github.com/thiagobraga/planner/commit/1f79ba68be5fa64f5aa098f131c949aa587dc4d4))


### Changed

* **api:** extract evaluateFilterQuery for ad-hoc filters ([9679ab3](https://github.com/thiagobraga/planner/commit/9679ab3f4380f49eb9fa3e84eb1c09be74b2533b))
* **api:** extract reparent validation to address CodeQL js/user-controlled-bypass ([ddf0ee8](https://github.com/thiagobraga/planner/commit/ddf0ee86b58385f9b882b4d86da7bd963d0de760))
* **api:** name token helpers after personal tokens ([83bcbcd](https://github.com/thiagobraga/planner/commit/83bcbcd9609349620efea963f1ffb118a842e592))
* **api:** remove /views/today, /upcoming and /month ([f09fe74](https://github.com/thiagobraga/planner/commit/f09fe7463306712eb30b8bd38292197e00e1cce0))
* **api:** rename bearer helper and document token hashing ([10d6a17](https://github.com/thiagobraga/planner/commit/10d6a17be3350f60992807ffae9716d4ce84e4d3))
* **api:** use personal token names in feat/mcp-server call sites ([068b204](https://github.com/thiagobraga/planner/commit/068b204f2c66afe68ce53021ebfec50bb335f150))
* **app:** extract Daily section helpers and DailyList ([f7c21bf](https://github.com/thiagobraga/planner/commit/f7c21bfd61587893a9506f21b770d595f0d6b8ca))
* **app:** keep iOS launch images out of the service worker precache ([511b2e8](https://github.com/thiagobraga/planner/commit/511b2e85e5726e6df8894c0710a8194744a1ad28))
* **app:** remove unused variables flagged by CodeQL ([4e24494](https://github.com/thiagobraga/planner/commit/4e24494d167da647fff55e61afe0049e2877328a))
* **app:** replace hardcoded overlay and syntax colors with theme tokens ([c3d9517](https://github.com/thiagobraga/planner/commit/c3d951783a31b5f9232b51dc1bac3be1982c83dc))
* **app:** replace Upcoming toggle with week navigation ([a0d2ba0](https://github.com/thiagobraga/planner/commit/a0d2ba0253de7f96c3c0b4cfd058067d940da8fe))
* **app:** replace Upcoming toggle with week navigation ([690a062](https://github.com/thiagobraga/planner/commit/690a062d1d0e9016a18a5c136722064e8be441b7))
* **collections:** store collapsed tree state in localStorage ([0ab7763](https://github.com/thiagobraga/planner/commit/0ab77636f1d01d8ded596afdfd7960dbb3e41d6f))
* **daily:** derive todayKey from a now state instead of an effect ([3c40eba](https://github.com/thiagobraga/planner/commit/3c40ebab44862afed9045aa416725f047fb92425))
* **mcp:** serve get_today and get_upcoming from dailyService ([35d9960](https://github.com/thiagobraga/planner/commit/35d9960a7b465799797881c1146c7fcfa64caeb4))
* **nav:** remove standalone Monthly page, route, and shortcuts ([1357788](https://github.com/thiagobraga/planner/commit/13577886539457432739344a8d58e1b7bd3ea1d0))
* remove subtitle prop from PageHeader ([9d9c5da](https://github.com/thiagobraga/planner/commit/9d9c5da718e438570eaafb6e673b7a957f17a278))
* **ui:** drop unneeded explicit ButtonGroup&lt;T&gt; type arguments ([34a6af7](https://github.com/thiagobraga/planner/commit/34a6af7c0437009da135c045af9b72b3e5517c92))
* **ui:** rebuild ButtonGroup on real Button, add Toolbar component ([ef9ab64](https://github.com/thiagobraga/planner/commit/ef9ab64f817d083257449c2a5b30a4332649b6c3))
* **ui:** unify page headers + segmented toggles into shared components ([089bb6a](https://github.com/thiagobraga/planner/commit/089bb6a3791d07da68ea3e5931c5575ef7459661))

## Changelog

All notable changes to Planner are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and versions follow
[Semantic Versioning](https://semver.org/). Entries below are generated by
release-please from Conventional Commits when a release PR is merged.
