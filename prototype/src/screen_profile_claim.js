"use strict";
/* Status badge on the store page and the "É o dono?" request (profile_claim_logic.js). The request is only a request:
   the city manager decides in #/gestor, and nothing about the store changes before that. Saved on this device only. */

function buildProfileBadgeHtml(business) {
  var badge = buildProfileBadge(business, loadProfileClaims());
  if (badge.code !== "SUCCESS_BADGE_BUILT") { return ""; }
  var claimHtml = "";
  if (badge.offersClaim) { claimHtml = '<button type="button" class="ghost-button profile-claim-button" data-profile-claim>É o dono? Peça para assumir este perfil</button>'; }
  if (badge.isClaimPending) { claimHtml = '<p class="profile-badge-meaning">Pedido enviado. O gestor da cidade vai conferir se você é mesmo do comércio.</p>'; }
  return '<div class="profile-badge profile-badge-' + badge.statusKey + '">' +
    '<details><summary><span class="manager-chip manager-chip-' + badge.statusKey + '">' + escapeHtmlText(badge.labelText) + "</span></summary>" +
    '<p class="profile-badge-meaning">' + escapeHtmlText(badge.meaningText) + "</p></details>" + claimHtml + "</div>";
}

var CLAIM_ERROR_MESSAGES = {
  ERROR_CLAIM_NAME_MISSING: "Escreva seu nome.",
  ERROR_CLAIM_ROLE_MISSING: "Diga qual é a sua ligação com o comércio.",
  ERROR_CLAIM_CONTACT_INVALID: "Escreva um telefone com DDD ou um e-mail para o gestor falar com você.",
  ERROR_CLAIM_ALREADY_PENDING: "Já existe um pedido esperando conferência para este comércio."
};

function openProfileClaimSheet(business, opener, onDone) {
  var roleOptions = CLAIM_ROLE_OPTIONS.map(function (roleText, roleIndex) {
    return '<label class="addon-option"><input type="radio" name="claim-role" value="' + escapeHtmlText(roleText) + '"' + (roleIndex === 0 ? " checked" : "") + "> " + escapeHtmlText(roleText) + "</label>";
  }).join("");
  var overlayElement = document.createElement("div");
  overlayElement.className = "sheet-overlay";
  overlayElement.innerHTML = '<div class="product-sheet" role="dialog" aria-modal="true" aria-labelledby="claim-title">' +
    '<div class="sheet-head"><h2 class="sheet-title" id="claim-title" tabindex="-1">Assumir o perfil de ' + escapeHtmlText(business.businessName) + "</h2>" +
    '<button type="button" class="sheet-close-button" id="claim-close" aria-label="Fechar">✕</button></div>' +
    '<p class="muted-text">Saber o telefone ou o endereço do comércio não basta. O gestor da cidade confere se você tem ligação com ele antes de liberar o perfil. Seu nome e contato ficam só neste aparelho nesta demonstração e somem em ' + PROFILE_CLAIM_RETENTION_DAYS + ' dias.</p>' +
    '<div class="field-group"><label class="field-label" for="claim-name">Seu nome</label><input id="claim-name" class="field-input" maxlength="80" autocomplete="name"></div>' +
    '<fieldset class="report-reasons"><legend class="field-label">Sua ligação com o comércio</legend>' + roleOptions + "</fieldset>" +
    '<div class="field-group" style="margin:14px 0"><label class="field-label" for="claim-contact">Telefone com DDD ou e-mail</label><input id="claim-contact" class="field-input" maxlength="80" autocomplete="off"></div>' +
    '<p class="field-error-text error-visible" id="claim-error" role="alert"></p>' +
    '<button type="button" class="primary-button" id="claim-send" style="margin:0">Enviar pedido</button></div>';
  document.body.appendChild(overlayElement);
  document.body.classList.add("sheet-open");
  function closeSheet() {
    document.removeEventListener("keydown", onKeydown);
    overlayElement.remove();
    document.body.classList.remove("sheet-open");
    if (opener && opener.focus) { opener.focus(); }
  }
  function onKeydown(keyEvent) { if (keyEvent.key === "Escape") { closeSheet(); } }
  document.addEventListener("keydown", onKeydown);
  overlayElement.addEventListener("click", function (clickEvent) { if (clickEvent.target === overlayElement) { closeSheet(); } });
  overlayElement.querySelector("#claim-close").addEventListener("click", closeSheet);
  overlayElement.querySelector("#claim-send").addEventListener("click", function () {
    var checkedRole = overlayElement.querySelector("input[name=claim-role]:checked");
    var resultCode = submitProfileClaim({ businessSlug: business.businessSlug, claimantName: overlayElement.querySelector("#claim-name").value,
      roleText: checkedRole ? checkedRole.value : "", contactText: overlayElement.querySelector("#claim-contact").value });
    if (resultCode !== "SUCCESS_CLAIM_SAVED") {
      overlayElement.querySelector("#claim-error").textContent = CLAIM_ERROR_MESSAGES[resultCode] || "Não foi possível enviar o pedido.";
      return;
    }
    closeSheet();
    showToastMessage("Pedido enviado. O gestor vai conferir.");
    if (onDone) { onDone(); }
  });
  overlayElement.querySelector("#claim-title").focus();
}

function wireProfileClaim(screenRootElement, business) {
  var claimButton = screenRootElement.querySelector("[data-profile-claim]");
  if (!claimButton) { return; }
  claimButton.addEventListener("click", function () {
    openProfileClaimSheet(business, claimButton, function () { renderBusinessScreen(screenRootElement, business.businessSlug); });
  });
}

/* In #/gestor: requests waiting for a decision, and the ones already decided. */
function buildClaimQueueHtml(storedClaims) {
  var claims = storedClaims.claims.slice().reverse();
  if (claims.length === 0) {
    return '<h2 class="section-heading">Pedidos para assumir perfil</h2><div class="empty-state">Nenhum pedido. Quando alguém tocar em “É o dono?” numa loja não reivindicada, ele aparece aqui.</div>';
  }
  return '<h2 class="section-heading">Pedidos para assumir perfil</h2><div class="owner-card manager-card">' + claims.map(function (claim) {
    var business = findDemoBusinessBySlug(claim.businessSlug);
    var statusInfo = CLAIM_STATUSES.find(function (status) { return status.statusKey === claim.statusKey; });
    var buttons = claim.statusKey === "pending"
      ? '<div class="manager-actions"><button type="button" class="ghost-button manager-action" data-claim-id="' + escapeHtmlText(claim.claimId) + '" data-claim-status="approved">Aprovar (titularidade conferida)</button>' +
        '<button type="button" class="ghost-button manager-action" data-claim-id="' + escapeHtmlText(claim.claimId) + '" data-claim-status="rejected">Recusar</button></div>'
      : '<p class="manager-meta">' + escapeHtmlText(claim.decidedByName) + ", " + formatManagerDateTime(claim.decidedAtMs) + "</p>";
    return '<div class="manager-item"><div class="manager-item-head"><strong>' + escapeHtmlText(business ? business.businessName : claim.businessSlug) + "</strong>" +
      '<span class="manager-chip manager-chip-' + (claim.statusKey === "approved" ? "fixed" : claim.statusKey === "rejected" ? "dismissed" : "open") + '">' + escapeHtmlText(statusInfo.statusLabel) + "</span></div>" +
      '<p class="manager-meta">' + escapeHtmlText(claim.claimantName) + " · " + escapeHtmlText(claim.roleText) + " · " + escapeHtmlText(claim.contactText) + "</p>" +
      '<p class="manager-meta">Pedido em ' + formatManagerDateTime(claim.atMs) + "</p>" + buttons + "</div>";
  }).join("") + "</div>";
}
