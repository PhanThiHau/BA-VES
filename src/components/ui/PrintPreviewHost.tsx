import { useEffect, useRef, useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { HStack, Layout, LayoutContent, LayoutFooter, VStack } from "@astryxdesign/core/Layout";
import { Text } from "@astryxdesign/core/Text";
import { Printer } from "lucide-react";
import { isRunningInElectron } from "../../constants/desktopRelease";
import { PRINT_PREVIEW_EVENT, type PrintPreviewDocument } from "../../utils/printPreview";

function PrintPreviewDialog({ preview, onClose }: { preview: PrintPreviewDocument; onClose: () => void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  const handleFrameLoad = () => {
    const doc = frame.current?.contentDocument;
    if (!doc?.body) return;
    doc.addEventListener("keydown", (event) => {
      if (event.key === "Escape") onClose();
    });
    const keepPreviewOpen = (event: MouseEvent) => {
      if ((event.target as Element | null)?.closest?.("a")) event.preventDefault();
    };
    doc.addEventListener("click", keepPreviewOpen);
    doc.addEventListener("auxclick", keepPreviewOpen);
    setReady(true);
  };

  const print = () => {
    setFailed(false);
    try {
      const printWindow = frame.current?.contentWindow;
      if (!printWindow) throw new Error("Print frame unavailable");
      printWindow.print();
    } catch {
      setFailed(true);
    }
  };

  return (
    <Dialog isOpen onOpenChange={(open) => { if (!open) onClose(); }} width="64rem" maxHeight="94dvh" padding={0}>
      <Layout
        header={<DialogHeader title="Xem trước bản in" subtitle={preview.title} onOpenChange={onClose} />}
        content={
          <LayoutContent>
            <iframe
              ref={frame}
              title={`Bản xem trước: ${preview.title}`}
              sandbox="allow-same-origin allow-modals"
              srcDoc={preview.html}
              onLoad={handleFrameLoad}
              className="block h-96 w-full border-0 lg:h-128"
            />
          </LayoutContent>
        }
        footer={
          <LayoutFooter>
            <VStack gap={2}>
              {isRunningInElectron() && navigator.userAgent.includes("Windows") && (
                <Text type="body">Để lưu PDF, chọn Microsoft Print to PDF trong hộp thoại Windows.</Text>
              )}
              {failed && <p role="alert">Không mở được hộp thoại in. Vui lòng thử lại.</p>}
              <HStack gap={2} hAlign="end">
                <Button label="Đóng" onClick={onClose} />
                <Button
                  label="In / Lưu PDF"
                  variant="primary"
                  icon={<Printer size={16} />}
                  isDisabled={!ready}
                  onClick={print}
                />
              </HStack>
            </VStack>
          </LayoutFooter>
        }
      />
    </Dialog>
  );
}

export function PrintPreviewHost() {
  const [request, setRequest] = useState<{ preview: PrintPreviewDocument; id: number } | null>(null);
  const nextId = useRef(0);

  useEffect(() => {
    const handlePreview = (event: Event) => {
      setRequest({ preview: (event as CustomEvent<PrintPreviewDocument>).detail, id: ++nextId.current });
    };
    window.addEventListener(PRINT_PREVIEW_EVENT, handlePreview);
    return () => window.removeEventListener(PRINT_PREVIEW_EVENT, handlePreview);
  }, []);

  return request && <PrintPreviewDialog key={request.id} preview={request.preview} onClose={() => setRequest(null)} />;
}
