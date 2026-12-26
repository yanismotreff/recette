const V = "https://www.gstatic.com/firebasejs/10.14.1/";
const $ = i => document.getElementById(i);
const msg = t => { $("loginMsg").textContent = t; };
const note = t => { $("msg").textContent = t; $("msg").hidden = false; };

async function lancer() {
  if (!window.FIREBASE || Object.values(window.FIREBASE).some(v => v === "A_REMPLIR"))
    return msg("Il reste à remplir le fichier config.js avec les valeurs de Firebase.");
  const [A, U, F] = await Promise.all(["app", "auth", "firestore"].map(m => import(V + "firebase-" + m + ".js")));
  const app = A.initializeApp(window.FIREBASE), auth = U.getAuth(app);
  const db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) });
  const ref = p => F.doc(db, ...p.split("/"));

  // Ce que la page utilise pour lire et enregistrer
  const base = {
    collection: c => ({ onSnapshot: (ok, ko) => F.onSnapshot(F.collection(db, c), ok, ko) }),
    doc: p => ({ set: d => F.setDoc(ref(p), d), update: d => F.updateDoc(ref(p), d), delete: () => F.deleteDoc(ref(p)) })
  };
  const enTexte = b => new Promise((ok, ko) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = ko; f.readAsDataURL(b); });
  const photos = {
    upload: async b => { if (b.size > 700000) throw Error("photo trop lourde"); return { id: await enTexte(b) }; },
    delete: async () => {}
  };
  window.claude = { use: async n => n === "db" ? base : n === "assets" ? photos : null };

  $("entrer").onclick = async () => {
    try { await U.signInWithPopup(auth, new U.GoogleAuthProvider()); }
    catch (e) {
      msg(e.code === "auth/unauthorized-domain" ? "Il faut ajouter l’adresse de ce site aux domaines autorisés dans Firebase."
        : e.code === "auth/popup-blocked" ? "Le navigateur a bloqué la fenêtre de connexion. Autorise-la et réessaie."
        : "La connexion n’a pas abouti. Réessaie.");
    }
  };
  $("sortir").onclick = async () => { await U.signOut(auth); location.reload(); };

  $("export").onclick = async () => {
    try {
      const [r, a] = await Promise.all([F.getDocs(F.collection(db, "recettes")), F.getDoc(ref("site/accueil"))]);
      const data = { accueil: a.exists() ? a.data() : null, recettes: r.docs.map(d => ({ ...d.data(), id: d.id })) };
      const l = document.createElement("a");
      l.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: "application/json" }));
      l.download = "sauvegarde-recettes.json"; l.click();
      setTimeout(() => URL.revokeObjectURL(l.href), 60000);
    } catch (e) { note("La sauvegarde n’a pas pu être téléchargée. Réessaie."); }
  };
  $("import").onclick = () => $("fichier").click();
  $("fichier").onchange = async () => {
    const f = $("fichier").files[0]; $("fichier").value = "";
    if (!f) return;
    try {
      const d = JSON.parse(await f.text()), deja = new Set((await F.getDocs(F.collection(db, "recettes"))).docs.map(x => x.id));
      let n = 0;
      if (d.accueil) await F.setDoc(ref("site/accueil"), d.accueil);
      for (const r of d.recettes || []) if (/^[\w-]+$/.test(r.id) && !deja.has(r.id)) { await F.setDoc(ref("recettes/" + r.id), r); n++; }
      note(n ? n + (n > 1 ? " recettes importées." : " recette importée.") : "Aucune nouvelle recette : elles étaient déjà toutes là.");
    } catch (e) { note("Ce fichier n’a pas pu être importé."); }
  };

  let ouvert = false;
  U.onAuthStateChanged(auth, u => {
    if (!u) { $("entrer").disabled = false; return; }
    if (ouvert) return;
    ouvert = true; $("login").hidden = true; $("pied").hidden = false;
    window.ouvrirCarnet();
    F.onSnapshot(ref("site/accueil"), s => {
      if (!s.exists()) return;
      const { nom, photo } = s.data();
      if (!/^data:image\/jpeg;base64,/.test(photo || "")) return;
      $("chefImg").src = photo; $("chefImg").alt = "Portrait de " + nom;
      $("chefNom").textContent = "Les recettes de " + nom; $("chef").hidden = false;
    }, () => {});
  });
}
lancer().catch(() => msg("Le site n’a pas pu se charger. Vérifie ta connexion internet et recharge la page."));
