#!/bin/bash
# Lance le jeu de ce dossier sur le RetroPie. Usage : bash lancer.sh nom_du_jeu
# Trouve un Python qui a pygame 2, garde les erreurs dans journal.txt et les
# montre à l'écran si le jeu ne démarre pas.
cd "$(dirname "$0")" || exit 1
JEU="$1"
PORTS="$(cd .. && pwd)"
MEMOIRE="$HOME/.python_des_jeux"  # le Python trouvé la dernière fois
exec 3>&1 4>&2 > journal.txt 2>&1

a_pygame() { RAISON="$("$@" -c 'import pygame; pygame.SCALED' 2>&1)"; }

# Les Python à essayer, un par ligne, du plus probable au plus lent à trouver.
candidats() {
  cat "$MEMOIRE" 2>/dev/null
  # Ceux dont se servent déjà les autres lanceurs du dossier ports.
  for lanceur in "$PORTS"/*.sh; do
    [ "$lanceur" -ef "$PORTS/$JEU.sh" ] && continue
    sed -E 's/#.*//' "$lanceur" | grep -oE '[^[:space:]"'"'"';&|=]*(/activate|python[0-9.]*)([[:space:]"'"'"';&|]|$)' |
      sed -E 's/[[:space:]"'"'"';&|]+$//; s#^(~|\$HOME|\$\{HOME\})/#'"$HOME"'/#; s#/activate$#/python3#' |
      while read -r p; do
        case "$p" in
          /*|python*) echo "$p" ;;
          */*) find "$PORTS" -maxdepth 6 -path "*/${p#./}" ;;
        esac
      done
  done
  echo python3
  compgen -c python3. | grep -E '^python3\.[0-9]+$' | sort -t. -k2 -rn
  find "$HOME" /opt /usr/local /srv -maxdepth 9 -regextype posix-extended -regex '.*/python3(\.[0-9]+)?' \
    -path '*bin/*' \( -type f -o -type l \) 2>/dev/null
}

grep PRETTY_NAME /etc/os-release
date
declare -A VUS
PY=()
while read -r p; do
  [ -n "$p" ] && [ -z "${VUS[$p]}" ] || continue
  VUS[$p]=1
  if a_pygame "$p"; then PY=("$p"); break; fi
  echo "Essayé : $p ($(tail -n 1 <<< "$RAISON" | sed 's/^.*: No such file/No such file/'))"
done < <(candidats)
if [ ${#PY[@]} -eq 0 ] && a_pygame sudo -n python3; then
  PY=(sudo -n python3)  # pygame installé pour l'administrateur seulement
fi

DEBUT=$SECONDS
if [ ${#PY[@]} -eq 0 ]; then
  echo "Aucun Python de cet appareil n'a pygame 2."
  CODE=1
else
  [ ${#PY[@]} -eq 1 ] && echo "${PY[0]}" > "$MEMOIRE"
  echo "Python : ${PY[*]}"
  # Les réglages d'image et de son des autres lanceurs servent aussi à ce jeu.
  while read -r reglage; do
    echo "Réglage repris : $reglage"
    export "$reglage"
  done < <(cat "$PORTS"/*.sh | grep -oE '\bSDL_[A-Z_]+=[A-Za-z0-9_:./-]+' | sort -u)
  "${PY[@]}" "$JEU.py" --mesure
  CODE=$?
fi
echo "Fin : code $CODE après $((SECONDS - DEBUT)) s"

# De quoi comprendre un problème sans clavier ni terminal sur le Pi.
{ id; ls -la "$PORTS" /opt/retropie/configs/ports; ls -ld /opt/retropie/configs/ports
  for lanceur in "$PORTS"/*.sh; do
    grep -q 'lancer\.sh\|journal\.txt' "$lanceur" || { echo "=== $lanceur"; cat "$lanceur"; }
  done; } > appareil.txt 2>&1

# RetroPie copie ce dossier sur la clé USB la prochaine fois qu'on la branche.
for base in /opt/retropie/configs/ports /opt/retropie/configs/all/emulationstation; do
  mkdir -p "$base/rapports/$JEU" && cp journal.txt appareil.txt "$base/rapports/$JEU/" || continue
  [ -f mesure.txt ] && cp mesure.txt "$base/rapports/$JEU/"
  break
done 2>/dev/null
sync

if [ "$CODE" -ne 0 ]; then
  exec 1>&3 2>&4
  clear
  echo "Le jeu $JEU n'a pas démarré. Prends cet écran en photo :"
  echo
  tail -n 18 journal.txt
  echo
  read -r -t 60 -p "Entrée, ou 60 secondes, pour revenir au menu."
fi
exit "$CODE"
