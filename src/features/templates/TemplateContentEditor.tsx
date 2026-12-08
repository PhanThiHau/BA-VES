import { useEffect, useState, type ReactNode } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import Highlight from "@tiptap/extension-highlight";
import TextAlign from "@tiptap/extension-text-align";
import { TextStyle } from "@tiptap/extension-text-style";
import Color from "@tiptap/extension-color";
import Image from "@tiptap/extension-image";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import { AlignCenter, AlignLeft, AlignRight, Bold, Highlighter, Italic, List, ListOrdered, Quote, Redo2, Table2, Underline, Undo2 } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { normalizeTemplateHtml, sanitizeTemplateHtml } from "../docs/docTemplateMapper";
import { FontSize } from "../docs/tiptapFontSize";
import {
  PreserveListStyle, PreserveSpanStyle, StyledDiv, StyledTable, StyledTableCell, StyledTableHeader, StyledTableRow,
} from "../docs/tiptapStyledHtml";
import { exitTable } from "../docs/tiptapTableExit";

type Props = {
  html: string;
  label: string;
  readOnly: boolean;
  onChange: (html: string) => void;
};

function FormatButton({ label, pressed, disabled, onClick, children }: {
  label: string;
  pressed?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <Button
      type="button" size="sm" variant={pressed ? "primary" : "ghost"}
      aria-label={label} aria-pressed={pressed} title={label} disabled={disabled}
      onMouseDown={(event) => event.preventDefault()} onClick={onClick}
    >
      {children}
    </Button>
  );
}

/** Mount a fresh editor when opening another template or changing document panels. */
export function TemplateContentEditor({ html, label, readOnly, onChange }: Props) {
  const [initialContent] = useState(() => normalizeTemplateHtml(html));
  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3, 4] }, link: { openOnClick: false } }),
      StyledDiv, PreserveSpanStyle, PreserveListStyle, TextStyle, Color, FontSize,
      StyledTable.configure({ resizable: true }), StyledTableRow, StyledTableHeader, StyledTableCell,
      Highlight.configure({ multicolor: true }),
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      Image.configure({ allowBase64: true }),
      TaskList, TaskItem.configure({ nested: true }),
      Placeholder.configure({ placeholder: "Bắt đầu soạn nội dung mẫu tại đây…" }),
    ],
    content: initialContent,
    editable: !readOnly,
    shouldRerenderOnTransaction: true,
    editorProps: {
      attributes: {
        class: "tiptap prose prose-slate min-h-96 max-w-none break-words outline-none",
        "aria-label": label,
        "aria-multiline": "true",
        role: "textbox",
      },
      transformPastedHTML: sanitizeTemplateHtml,
    },
    onUpdate: ({ editor }) => {
      let hasStructure = false;
      editor.state.doc.descendants((node) => {
        if (["image", "table", "horizontalRule"].includes(node.type.name)) hasStructure = true;
      });
      onChange(editor.getText().trim() || hasStructure ? editor.getHTML() : "");
    },
  });

  useEffect(() => {
    if (!editor) return;
    editor.setEditable(!readOnly, false);
    editor.setOptions({
      editorProps: {
        ...editor.options.editorProps,
        handleKeyDown: (_, event) => {
          if (readOnly || !(event.metaKey || event.ctrlKey) || event.key !== "Enter") return false;
          if (!exitTable(editor)) return false;
          event.preventDefault();
          return true;
        },
      },
    });
  }, [editor, readOnly]);

  if (!editor) return <p role="status" className="p-5 text-sm text-slate">Đang mở trình soạn thảo…</p>;

  const headingLevel = editor.isActive("heading") ? Number(editor.getAttributes("heading").level) : 0;
  const inTable = editor.isActive("table");

  return (
    <section className="overflow-hidden rounded-xl border border-slate/20 bg-offwhite" aria-label="Trình soạn thảo tài liệu">
      {!readOnly && (
        <section className="flex flex-wrap items-center gap-1 border-b border-slate/20 bg-white px-3 py-2" aria-label="Định dạng tài liệu">
          <FormatButton label="Hoàn tác" disabled={!editor.can().undo()} onClick={() => editor.chain().focus().undo().run()}><Undo2 size={16} /></FormatButton>
          <FormatButton label="Làm lại" disabled={!editor.can().redo()} onClick={() => editor.chain().focus().redo().run()}><Redo2 size={16} /></FormatButton>
          <select
            aria-label="Kiểu đoạn văn" value={headingLevel}
            className="mx-1 rounded-lg border border-slate/20 bg-white px-2 py-1 text-xs font-medium text-navy"
            onChange={(event) => {
              const level = Number(event.target.value) as 0 | 1 | 2 | 3 | 4;
              if (level) editor.chain().focus().setHeading({ level }).run();
              else editor.chain().focus().setParagraph().run();
            }}
          >
            <option value={0}>Văn bản</option>
            <option value={1}>Tiêu đề 1</option>
            <option value={2}>Tiêu đề 2</option>
            <option value={3}>Tiêu đề 3</option>
            <option value={4}>Tiêu đề 4</option>
          </select>
          <FormatButton label="In đậm" pressed={editor.isActive("bold")} onClick={() => editor.chain().focus().toggleBold().run()}><Bold size={16} /></FormatButton>
          <FormatButton label="In nghiêng" pressed={editor.isActive("italic")} onClick={() => editor.chain().focus().toggleItalic().run()}><Italic size={16} /></FormatButton>
          <FormatButton label="Gạch chân" pressed={editor.isActive("underline")} onClick={() => editor.chain().focus().toggleUnderline().run()}><Underline size={16} /></FormatButton>
          <FormatButton label="Tô sáng" pressed={editor.isActive("highlight")} onClick={() => editor.chain().focus().toggleHighlight().run()}><Highlighter size={16} /></FormatButton>
          <FormatButton label="Căn trái" pressed={editor.isActive({ textAlign: "left" })} onClick={() => editor.chain().focus().setTextAlign("left").run()}><AlignLeft size={16} /></FormatButton>
          <FormatButton label="Căn giữa" pressed={editor.isActive({ textAlign: "center" })} onClick={() => editor.chain().focus().setTextAlign("center").run()}><AlignCenter size={16} /></FormatButton>
          <FormatButton label="Căn phải" pressed={editor.isActive({ textAlign: "right" })} onClick={() => editor.chain().focus().setTextAlign("right").run()}><AlignRight size={16} /></FormatButton>
          <FormatButton label="Danh sách" pressed={editor.isActive("bulletList")} onClick={() => editor.chain().focus().toggleBulletList().run()}><List size={16} /></FormatButton>
          <FormatButton label="Danh sách đánh số" pressed={editor.isActive("orderedList")} onClick={() => editor.chain().focus().toggleOrderedList().run()}><ListOrdered size={16} /></FormatButton>
          <FormatButton label="Trích dẫn" pressed={editor.isActive("blockquote")} onClick={() => editor.chain().focus().toggleBlockquote().run()}><Quote size={16} /></FormatButton>
          <FormatButton label="Chèn bảng" disabled={inTable} onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}><Table2 size={16} /></FormatButton>
          {inTable && (
            <select
              aria-label="Chỉnh sửa bảng" value=""
              className="rounded-lg border border-slate/20 bg-white px-2 py-1 text-xs font-medium text-navy"
              onChange={(event) => {
                const chain = editor.chain().focus();
                switch (event.target.value) {
                  case "add-row": chain.addRowAfter().run(); break;
                  case "delete-row": chain.deleteRow().run(); break;
                  case "add-column": chain.addColumnAfter().run(); break;
                  case "delete-column": chain.deleteColumn().run(); break;
                  case "delete-table": chain.deleteTable().run(); break;
                }
              }}
            >
              <option value="" disabled>Chỉnh sửa bảng</option>
              <option value="add-row">Thêm hàng bên dưới</option>
              <option value="delete-row">Xóa hàng hiện tại</option>
              <option value="add-column">Thêm cột bên phải</option>
              <option value="delete-column">Xóa cột hiện tại</option>
              <option value="delete-table">Xóa bảng</option>
            </select>
          )}
        </section>
      )}
      <article className="mx-auto my-4 max-w-3xl overflow-x-auto rounded-md border border-slate/15 bg-white p-5 shadow-sm sm:my-6 sm:px-10 sm:py-8">
        <EditorContent editor={editor} />
      </article>
    </section>
  );
}
