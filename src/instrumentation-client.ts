/**
 * Browser extensions (notably Bis) inject a `bis_skin_checked` attribute into
 * the DOM before React hydrates. React treats those injected attributes as a
 * hydration mismatch even though the app's HTML is stable.
 *
 * `instrumentation-client` runs after the document loads and before React
 * hydration, so strip the attribute synchronously there and keep removing any
 * that arrive afterwards.
 */
const EXTENSION_ATTRIBUTE = "bis_skin_checked";

function stripExtensionAttribute(root: ParentNode) {
  root
    .querySelectorAll?.(`[${EXTENSION_ATTRIBUTE}]`)
    .forEach((element) => element.removeAttribute(EXTENSION_ATTRIBUTE));
}

if (typeof document !== "undefined") {
  stripExtensionAttribute(document);

  new MutationObserver((records) => {
    for (const record of records) {
      if (
        record.type === "attributes" &&
        record.attributeName === EXTENSION_ATTRIBUTE
      ) {
        (record.target as Element).removeAttribute(EXTENSION_ATTRIBUTE);
      } else if (record.type === "childList") {
        record.addedNodes.forEach((node) => {
          if (node.nodeType !== Node.ELEMENT_NODE) return;
          const element = node as Element;
          if (element.hasAttribute(EXTENSION_ATTRIBUTE)) {
            element.removeAttribute(EXTENSION_ATTRIBUTE);
          }
          stripExtensionAttribute(element);
        });
      }
    }
  }).observe(document.documentElement, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: [EXTENSION_ATTRIBUTE],
  });
}
