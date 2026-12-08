import { Extension, Node, mergeAttributes } from "@tiptap/core";
import { Table } from "@tiptap/extension-table";
import { TableCell } from "@tiptap/extension-table-cell";
import { TableHeader } from "@tiptap/extension-table-header";
import { TableRow } from "@tiptap/extension-table-row";

/** Inline styles the text-style marks already store on their own. */
const OWNED_TEXT_STYLE = /^(color|font-size|font-family)\s*:/i;

function keptSpanStyle(style: string | null): string | null {
  if (!style) return null;
  const kept = style
    .split(";")
    .map((part) => part.trim())
    .filter((part) => part && !OWNED_TEXT_STYLE.test(part));
  return kept.length ? kept.join("; ") : null;
}

function styleAttribute() {
  return {
    style: {
      default: null as string | null,
      parseHTML: (element: HTMLElement) => element.getAttribute("style"),
      renderHTML: (attributes: { style?: string | null }) => {
        if (!attributes.style) return {};
        return { style: attributes.style };
      },
    },
  };
}

function withStyleAttribute<T extends { extend: (config: Record<string, unknown>) => T }>(node: T): T {
  return node.extend({
    addAttributes() {
      const parent =
        typeof (this as { parent?: () => Record<string, unknown> }).parent === "function"
          ? (this as { parent: () => Record<string, unknown> }).parent()
          : {};
      return {
        ...(parent ?? {}),
        ...styleAttribute(),
      };
    },
  });
}

/** Confluence callout boxes: `<div style="background...; border-left...">`. */
export const StyledDiv = Node.create({
  name: "styledDiv",
  group: "block",
  content: "block+",
  defining: true,

  addAttributes() {
    return styleAttribute();
  },

  parseHTML() {
    return [
      {
        tag: "div",
        getAttrs: (element) => {
          if (!(element instanceof HTMLElement)) return false;
          const className = element.getAttribute("class") || "";
          if (/page-break|a4-page|tableWrapper|baves-a4/.test(className)) return false;
          const style = element.getAttribute("style");
          if (!style) return false;
          return { style };
        },
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes), 0];
  },
});

/** Badge padding, radius, background and weight on `<span style="...">`. */
export const PreserveSpanStyle = Extension.create({
  name: "preserveSpanStyle",

  addGlobalAttributes() {
    return [
      {
        types: ["textStyle"],
        attributes: {
          cssStyle: {
            default: null,
            parseHTML: (element: HTMLElement) => keptSpanStyle(element.getAttribute("style")),
            renderHTML: (attributes: { cssStyle?: string | null }) => {
              if (!attributes.cssStyle) return {};
              return { style: attributes.cssStyle };
            },
          },
        },
      },
    ];
  },
});

/** `style` on lists used by the deliverable HTML templates. */
export const PreserveListStyle = Extension.create({
  name: "preserveListStyle",

  addGlobalAttributes() {
    return [
      {
        types: ["bulletList", "orderedList"],
        attributes: styleAttribute(),
      },
    ];
  },
});

export const StyledTable = withStyleAttribute(Table);
export const StyledTableRow = withStyleAttribute(TableRow);
export const StyledTableCell = withStyleAttribute(TableCell);
export const StyledTableHeader = withStyleAttribute(TableHeader);
