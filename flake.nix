{
  description = "KingOfTime Diff Chrome/Firefox Extension";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixpkgs-unstable";
    flake-utils.url = "github:numtide/flake-utils";
  };

  outputs =
    {
      nixpkgs,
      flake-utils,
      ...
    }:
    let
      # NOTE: url and hash are auto-updated by .github/workflows/update-flake-amo.yml
      amoUrl = "https://addons.mozilla.org/firefox/downloads/file/5347996/kotdiff-1.11.0.xpi";
      amoHash = "sha256-7Y14W8UlYkgkcFZirfT2gPRU2zK4cQUGxseqOGB1/jE=";
    in
    flake-utils.lib.eachDefaultSystem (
      system:
      let
        pkgs = nixpkgs.legacyPackages.${system};

        # チェックに要るツール。devShell と CI はこの 1 つの一覧を読む。
        # ワークフローに名前を書き写すと、片方にだけ足して他方で落ちる
        toolchain = pkgs.buildEnv {
          name = "kotdiff-toolchain";
          paths = with pkgs; [
            # lint・fmt・型チェック・テスト・ビルドは npm の vite-plus が持つ
            nodejs_22
            pnpm
            typos
          ];
        };
      in
      {
        packages.toolchain = toolchain;

        packages.default = pkgs.stdenv.mkDerivation {
          name = "kotdiff-firefox-xpi";

          src = pkgs.fetchurl {
            url = amoUrl;
            hash = amoHash;
          };

          passthru.addonId = "kotdiff@example.com";

          preferLocalBuild = true;
          allowSubstitutes = true;

          buildCommand = ''
            dst="$out/share/mozilla/extensions/{ec8030f7-c20a-464f-9b0e-13a3a9e97384}"
            mkdir -p "$dst"
            install -v -m644 "$src" "$dst/kotdiff@example.com.xpi"
          '';
        };

        devShells.default = pkgs.mkShell {
          packages = [
            toolchain
            # 画面を手で見るときと pnpm e2e で使う。CI は使わないので toolchain に入れない
            pkgs.agent-browser
          ];
        };
      }
    );
}
