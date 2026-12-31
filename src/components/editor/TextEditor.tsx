import {
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
} from 'react';
import { useTranslations } from 'next-intl';
import { Button, ButtonGroup, HStack, Text } from '@chakra-ui/react';
import type { Editor } from '@tiptap/react';
import { Check, Copy, Eye, Pencil, X } from 'lucide-react';

import { formatDatetime } from '@/utils/datetime';

import { editorToPlainText } from '@/components/editor/plain-text';
import {
  EditorToolbar,
  useEditorContent,
  useRichTextEditor,
} from '@/components/editor/RichTextInput';
import {
  flushContentCss,
  RichTextEditor,
} from '@/components/ui/rich-text-editor';

type TextEditorProps = {
  content: string;
  onSave: (html: string) => Promise<boolean> | boolean;
} & Partial<{
  canEdit: boolean;
  lastUpdated: Date;
  header: ReactNode;
}>;

/** Preview / edit / save lifecycle over a single editor instance. */
function useEditableContent({
  content,
  onSave,
}: Pick<TextEditorProps, 'content' | 'onSave'>) {
  const [isWriting, setIsWriting] = useState(false);
  const [isSaving, startTransition] = useTransition();

  // Dirty when the document differs from the last saved or loaded HTML.
  const savedHTML = useRef<string>(undefined);
  const [isDirty, setIsDirty] = useState(false);
  const markSaved = useCallback((editor: Editor) => {
    savedHTML.current = editor.getHTML();
    setIsDirty(false);
  }, []);

  const editor = useRichTextEditor({
    content,
    // Lock only while saving, so saving from preview shows no editing chrome.
    editable: isWriting && !isSaving,
    onCreate: ({ editor }) => markSaved(editor),
    onUpdate: ({ editor }) =>
      setIsDirty(editor.getHTML() !== savedHTML.current),
  });

  // Pick up freshly saved content, but never over a draft in progress.
  useEditorContent(editor, content, { paused: isWriting, onLoad: markSaved });

  // Take the mounted editor: the actions only render once it exists.
  const cancel = (mounted: Editor) => {
    setIsWriting(false);
    mounted.commands.setContent(content, { emitUpdate: false });
    markSaved(mounted);
  };

  const save = (mounted: Editor) => {
    startTransition(async () => {
      if (await onSave(mounted.getHTML())) {
        markSaved(mounted);
        setIsWriting(false);
      }
    });
  };

  return {
    editor,
    isWriting,
    isSaving,
    isDirty,
    save,
    cancel,
    toggleMode: () => setIsWriting((writing) => !writing),
  };
}

/** Copy as HTML + plain text; fall back to plain text only. */
async function copyEditorContent(editor: Editor, footer?: string) {
  const text = [editorToPlainText(editor.state.doc), footer]
    .filter(Boolean)
    .join('\n\n');
  const html = editor.getHTML() + (footer ? `<p>${footer}</p>` : '');

  try {
    await navigator.clipboard.write([
      new ClipboardItem({
        'text/html': new Blob([html], { type: 'text/html' }),
        'text/plain': new Blob([text], { type: 'text/plain' }),
      }),
    ]);
  } catch (error) {
    if (!navigator.clipboard?.writeText) throw error;
    await navigator.clipboard.writeText(text);
  }
}

const COPIED_FEEDBACK_MS = 2000;

function CopyButton({
  editor,
  lastUpdated,
}: {
  editor: Editor;
  lastUpdated?: Date;
}) {
  const t = useTranslations('components.textEditor');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), COPIED_FEEDBACK_MS);
    return () => clearTimeout(timer);
  }, [copied]);

  const copy = async () => {
    try {
      await copyEditorContent(
        editor,
        lastUpdated && t('lastUpdated', { date: formatDatetime(lastUpdated) }),
      );
      setCopied(true);
    } catch {
      // Clipboard unavailable or permission denied; leave the button unchanged.
    }
  };

  return (
    <Button size="sm" variant="outline" colorPalette="pink" onClick={copy}>
      {copied ? <Check /> : <Copy />}
      {copied ? t('copied') : t('copy')}
    </Button>
  );
}

/** Keep or drop a pending draft. Shared by the editor footer and preview. */
function DraftActions({
  label,
  isSaving,
  onSave,
  onCancel,
}: {
  label?: string;
  isSaving: boolean;
  onSave: () => void;
  onCancel: () => void;
}) {
  const t = useTranslations('components.textEditor');
  const tCommon = useTranslations('common');
  const labelId = useId();

  return (
    <HStack
      role={label && 'group'}
      aria-labelledby={label && labelId}
      flexWrap="wrap"
    >
      {label && (
        <Text
          id={labelId}
          textStyle="secondary"
          fontWeight="medium"
          color="orange.fg"
        >
          {label}
        </Text>
      )}
      <ButtonGroup size="sm" variant="outline" attached>
        <Button colorPalette="red" disabled={isSaving} onClick={onCancel}>
          <X />
          {tCommon('cancel')}
        </Button>
        <Button
          colorPalette="green"
          loading={isSaving}
          loadingText={t('saving')}
          onClick={onSave}
        >
          <Check />
          {tCommon('save')}
        </Button>
      </ButtonGroup>
    </HStack>
  );
}

export default function TextEditor({
  content,
  onSave,
  canEdit = true,
  lastUpdated,
  header,
}: TextEditorProps) {
  const t = useTranslations('components.textEditor');
  const tCommon = useTranslations('common');
  const { editor, isWriting, isSaving, isDirty, toggleMode, cancel, save } =
    useEditableContent({ content, onSave });

  if (!editor) return null;

  const saveDraft = () => save(editor);
  const cancelDraft = () => cancel(editor);

  return (
    <>
      <HStack justifyContent="space-between" flexWrap="wrap">
        {header}
        <HStack flexWrap="wrap" justifyContent="flex-end">
          {!isWriting && isDirty && (
            <DraftActions
              label={t('saveChanges')}
              isSaving={isSaving}
              onSave={saveDraft}
              onCancel={cancelDraft}
            />
          )}

          <CopyButton editor={editor} lastUpdated={lastUpdated} />
          {canEdit && (
            <Button size="sm" disabled={isSaving} onClick={toggleMode}>
              {isWriting ? <Eye /> : <Pencil />}
              {isWriting ? t('preview') : tCommon('edit')}
            </Button>
          )}
        </HStack>
      </HStack>

      {/* One Root for both modes so `EditorContent` never remounts. */}
      <RichTextEditor.Root
        editor={editor}
        disabled={isSaving}
        borderWidth={isWriting ? 1 : 0}
        rounded="md"
        css={isWriting ? undefined : flushContentCss}
      >
        {isWriting && <EditorToolbar />}

        <RichTextEditor.Content />

        {isWriting && (
          <RichTextEditor.Footer justifyContent="flex-end">
            <DraftActions
              isSaving={isSaving}
              onSave={saveDraft}
              onCancel={cancelDraft}
            />
          </RichTextEditor.Footer>
        )}
      </RichTextEditor.Root>

      {!isWriting && lastUpdated && (
        <Text
          textStyle="secondary"
          paddingTop={4}
          color="GrayText"
          borderTopWidth={1}
        >
          {t('lastUpdated', { date: formatDatetime(lastUpdated) })}
        </Text>
      )}
    </>
  );
}
