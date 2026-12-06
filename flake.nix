{
  description = "Web development shell";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-25.11";

  outputs = { self, nixpkgs }:
  let
    system = "aarch64-darwin";
    pkgs = nixpkgs.legacyPackages.${system};
    # Only used when the project has no installed Vite executable.
    vite = pkgs.writeShellScriptBin "vite" ''
      if [ -f package.json ]; then
        echo "No local Vite found. Install the project's dependencies or use its own dev script." >&2
        exit 1
      fi
      exec ${pkgs.nodejs_22}/bin/npm exec -- vite@7.3.8 "$@"
    '';
  in {
    devShells.${system}.default = pkgs.mkShell {
      packages = [ pkgs.nodejs_22 pkgs.corepack_22 vite ];

      shellHook = ''
        export PATH="$PWD/node_modules/.bin:$PATH"
        export CHOKIDAR_USEPOLLING=false
        export XDG_CACHE_HOME="$PWD/.cache"
        export npm_config_cache="$XDG_CACHE_HOME/npm"
        export npm_config_update_notifier=false
        export COREPACK_HOME="$XDG_CACHE_HOME/corepack"
      '';
    };
  };
}
