(function () {
  "use strict";

  var SUPABASE_URL = "https://pwsayfyjndignhqkxikv.supabase.co";
  var SUPABASE_ANON_KEY = "sb_publishable_6tvMsIDXEhzvDIWN0ySy2Q_A3sikSuo";
  var SUPABASE_HEADERS = { "apikey": SUPABASE_ANON_KEY, "Authorization": "Bearer " + SUPABASE_ANON_KEY };
  var BUCKET = "fallas-evidencia";
  var DRAFT_KEY = "fallasReporteDraft_v1";
  var OPERADOR_KEY = "fallasReporteOperador_v1";

  // ---- small helpers ----
  function $(id) { return document.getElementById(id); }
  function pad(n) { return n < 10 ? "0" + n : "" + n; }

  function formatFechaHora(d) {
    var dias = ["domingo","lunes","martes","miércoles","jueves","viernes","sábado"];
    var meses = ["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
    var h = d.getHours();
    var ampm = h >= 12 ? "p.m." : "a.m.";
    var h12 = h % 12 || 12;
    return dias[d.getDay()] + " " + d.getDate() + " de " + meses[d.getMonth()] + ", " + pad(h12) + ":" + pad(d.getMinutes()) + " " + ampm;
  }
  function tickClock() { $("fechaHora").value = formatFechaHora(new Date()); }
  tickClock();
  setInterval(tickClock, 15000);

  function showToast(text, kind) {
    var t = $("toast");
    t.textContent = text;
    t.className = "toast show " + (kind || "ok");
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(function () { t.className = "toast " + (kind || "ok"); }, 3800);
  }

  // ---- iOS install hint (no native beforeinstallprompt on iOS Safari) ----
  (function () {
    var isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
    var isStandalone = window.navigator.standalone === true ||
      (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches);
    if (isIos && !isStandalone && !localStorage.getItem("fallasIosBannerDismissed")) {
      $("iosInstallBanner").hidden = false;
    }
    $("closeIosBanner").addEventListener("click", function () {
      $("iosInstallBanner").hidden = true;
      localStorage.setItem("fallasIosBannerDismissed", "1");
    });
  })();

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch(function () {});
  }

  // ---- geolocation ----
  var lastCoords = null;
  if ("geolocation" in navigator) {
    navigator.geolocation.getCurrentPosition(function (pos) {
      lastCoords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      $("ubicacion").value = pos.coords.latitude.toFixed(5) + ", " + pos.coords.longitude.toFixed(5);
    }, function () {
      $("ubicacion").value = "No disponible";
    }, { enableHighAccuracy: true, timeout: 10000 });
  } else {
    $("ubicacion").value = "No disponible";
  }

  // ---- remembered operador name ----
  var savedOperador = localStorage.getItem(OPERADOR_KEY);
  if (savedOperador) $("operador").value = savedOperador;
  $("operador").addEventListener("change", function () {
    localStorage.setItem(OPERADOR_KEY, $("operador").value.trim());
  });

  // ---- placas → unidad/tipo/sucursal autofill, read-only from the main
  // fleet data (same public row the admin dashboard reads/writes) ----
  var flotaByPlacas = {};
  fetch(SUPABASE_URL + "/rest/v1/flota_estatus?id=eq.1&select=data", { headers: SUPABASE_HEADERS })
    .then(function (r) { return r.json(); })
    .then(function (rows) {
      var data = rows && rows[0] && rows[0].data;
      if (!data || !Array.isArray(data.rows)) return;
      var datalist = $("placasList");
      data.rows.forEach(function (r) {
        var p = (r.placasTractor || "").trim().toUpperCase();
        if (!p) return;
        flotaByPlacas[p] = r;
        var opt = document.createElement("option");
        opt.value = r.placasTractor;
        datalist.appendChild(opt);
      });
    })
    .catch(function () { /* autofill is a convenience, not required to submit */ });

  function applyAutofillFromPlacas() {
    var p = $("placas").value.trim().toUpperCase();
    var match = flotaByPlacas[p];
    if (!match) return;
    if (!$("economico").value) $("economico").value = match.unidad || "";
    $("tipoUnidad").value = match.tipoUnidad || "—";
    $("sucursal").value = match.sucursal || "—";
  }
  $("placas").addEventListener("change", applyAutofillFromPlacas);
  $("placas").addEventListener("input", applyAutofillFromPlacas);

  // ---- descripción char counter ----
  $("descripcion").addEventListener("input", function () {
    $("charCount").textContent = $("descripcion").value.length;
  });

  // ---- condición radio styling ----
  Array.prototype.forEach.call(document.querySelectorAll(".condicion-opt"), function (opt) {
    opt.addEventListener("click", function () {
      Array.prototype.forEach.call(document.querySelectorAll(".condicion-opt"), function (o) {
        o.classList.remove("active");
      });
      opt.classList.add("active");
    });
  });
  function getCondicion() {
    var checked = document.querySelector('input[name="condicion"]:checked');
    return checked ? checked.value : "Operativa con falla";
  }

  // ---- evidencias: photos/videos picked, listed, removable ----
  var fotos = [];
  var videos = [];

  function renderEvidenciaList(list, files) {
    list.innerHTML = "";
    files.forEach(function (f, i) {
      var li = document.createElement("li");
      var span = document.createElement("span");
      span.textContent = f.name + " (" + (f.size / 1024 / 1024).toFixed(1) + " MB)";
      var btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = "✕";
      btn.addEventListener("click", function () {
        files.splice(i, 1);
        renderEvidenciaList(list, files);
      });
      li.appendChild(span);
      li.appendChild(btn);
      list.appendChild(li);
    });
  }

  $("fotosInput").addEventListener("change", function (e) {
    fotos = fotos.concat(Array.prototype.slice.call(e.target.files));
    renderEvidenciaList($("fotosList"), fotos);
    e.target.value = "";
  });
  $("videosInput").addEventListener("change", function (e) {
    videos = videos.concat(Array.prototype.slice.call(e.target.files));
    renderEvidenciaList($("videosList"), videos);
    e.target.value = "";
  });

  // ---- draft (text fields only — files are not persisted across reloads) ----
  function collectDraftFields() {
    return {
      operador: $("operador").value,
      placas: $("placas").value,
      economico: $("economico").value,
      kilometraje: $("kilometraje").value,
      descripcion: $("descripcion").value,
      condicion: getCondicion()
    };
  }
  function loadDraft() {
    var raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return;
    try {
      var d = JSON.parse(raw);
      if (d.operador && !$("operador").value) $("operador").value = d.operador;
      if (d.placas) { $("placas").value = d.placas; applyAutofillFromPlacas(); }
      if (d.economico) $("economico").value = d.economico;
      if (d.kilometraje) $("kilometraje").value = d.kilometraje;
      if (d.descripcion) { $("descripcion").value = d.descripcion; $("charCount").textContent = d.descripcion.length; }
      if (d.condicion) {
        var radio = document.querySelector('input[name="condicion"][value="' + d.condicion.replace(/"/g, "") + '"]');
        if (radio) { radio.checked = true; radio.closest(".condicion-opt").click(); }
      }
    } catch (e) { /* ignore a corrupted draft */ }
  }
  loadDraft();

  $("btnBorrador").addEventListener("click", function () {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(collectDraftFields()));
    showToast("Borrador guardado en este celular", "ok");
  });

  function clearDraft() { localStorage.removeItem(DRAFT_KEY); }

  // ---- upload one file to Supabase Storage, return its public URL ----
  function uploadFile(file, folderHint) {
    var safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    var path = folderHint + "/" + Date.now() + "_" + Math.random().toString(36).slice(2, 8) + "_" + safeName;
    return fetch(SUPABASE_URL + "/storage/v1/object/" + BUCKET + "/" + path, {
      method: "POST",
      headers: Object.assign({ "Content-Type": file.type || "application/octet-stream" }, SUPABASE_HEADERS),
      body: file
    }).then(function (res) {
      if (!res.ok) return res.text().then(function (t) { throw new Error("Upload " + res.status + ": " + t); });
      return SUPABASE_URL + "/storage/v1/object/public/" + BUCKET + "/" + path;
    });
  }

  function setSubmitting(isSubmitting, label) {
    $("btnEnviar").disabled = isSubmitting;
    $("btnEnviar").textContent = label;
  }

  $("btnEnviar").addEventListener("click", function () {
    var placas = $("placas").value.trim();
    var descripcion = $("descripcion").value.trim();
    if (!placas) { showToast("El número de placas es obligatorio", "err"); $("placas").focus(); return; }
    if (!descripcion) { showToast("Describe la falla antes de enviar", "err"); $("descripcion").focus(); return; }

    setSubmitting(true, "Subiendo evidencias…");
    var folderHint = placas.replace(/[^a-zA-Z0-9]/g, "") + "_" + Date.now();

    Promise.all(fotos.map(function (f) { return uploadFile(f, folderHint + "/fotos"); }))
      .then(function (fotoUrls) {
        return Promise.all(videos.map(function (f) { return uploadFile(f, folderHint + "/videos"); }))
          .then(function (videoUrls) { return { fotoUrls: fotoUrls, videoUrls: videoUrls }; });
      })
      .then(function (uploaded) {
        setSubmitting(true, "Enviando reporte…");
        var body = {
          operador: $("operador").value.trim() || null,
          placas: placas,
          economico: $("economico").value.trim() || null,
          tipo_unidad: $("tipoUnidad").value === "Automático" ? null : $("tipoUnidad").value,
          sucursal: $("sucursal").value === "Automático" ? null : $("sucursal").value,
          kilometraje: $("kilometraje").value.trim() || null,
          lat: lastCoords ? lastCoords.lat : null,
          lng: lastCoords ? lastCoords.lng : null,
          descripcion: descripcion,
          condicion: getCondicion(),
          fotos: uploaded.fotoUrls,
          videos: uploaded.videoUrls
        };
        return fetch(SUPABASE_URL + "/rest/v1/fallas_reportes", {
          method: "POST",
          headers: Object.assign({ "Content-Type": "application/json", "Prefer": "return=representation" }, SUPABASE_HEADERS),
          body: JSON.stringify(body)
        });
      })
      .then(function (res) {
        if (!res.ok) return res.text().then(function (t) { throw new Error("Insert " + res.status + ": " + t); });
        return res.json();
      })
      .then(function (rows) {
        var folio = rows && rows[0] && rows[0].folio;
        showToast("✓ Reporte enviado" + (folio ? " — folio " + folio : ""), "ok");
        clearDraft();
        $("placas").value = "";
        $("economico").value = "";
        $("tipoUnidad").value = "Automático";
        $("sucursal").value = "Automático";
        $("kilometraje").value = "";
        $("descripcion").value = "";
        $("charCount").textContent = "0";
        fotos = []; videos = [];
        renderEvidenciaList($("fotosList"), fotos);
        renderEvidenciaList($("videosList"), videos);
        setSubmitting(false, "➤ Enviar reporte");
      })
      .catch(function (err) {
        console.error(err);
        showToast("No se pudo enviar. Se guardó un borrador — vuelve a intentar.", "err");
        localStorage.setItem(DRAFT_KEY, JSON.stringify(collectDraftFields()));
        setSubmitting(false, "➤ Enviar reporte");
      });
  });
})();
