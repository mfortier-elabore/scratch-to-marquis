// Le piano MIDI pour un jeu : la page a la permission de l'écouter, pas le
// cadre isolé où roule le jeu. Elle lui envoie les messages un par un.
export const brancher = async cadre => {
  const dire = (quoi, valeur) => { if (cadre.contentWindow) cadre.contentWindow.postMessage({quoi, valeur}, '*'); };
  try {
    const midi = await navigator.requestMIDIAccess();
    const ecouter = () => {
      if (!cadre.isConnected) { midi.onstatechange = null; return; }
      const entrees = [...midi.inputs.values()];
      dire('piano', entrees.some(e => e.state === 'connected'));
      for (const e of entrees) {
        e.onmidimessage = ({data}) => {
          if (!cadre.isConnected) e.onmidimessage = null;
          else if (data[0] < 240) dire('note', [data[0], data[1], data[2] || 0]);
        };
      }
    };
    midi.onstatechange = ecouter;
    ecouter();
  } catch (e) {
    dire('pianoRefuse', e.message);
  }
};
