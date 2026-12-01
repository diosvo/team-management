'use client';

import { type ComponentType, useEffect, useMemo, useRef } from 'react';
import { useTranslations } from 'next-intl';
import { Box, Span, Text, useFieldContext } from '@chakra-ui/react';
import { CharacterCount } from '@tiptap/extensions';
import {
  type Editor,
  type EditorOptions,
  useEditor,
  useEditorState,
} from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';

import {
  Control,
  RichTextEditor,
  type RichTextEditorProps,
  type RichTextEditorToolbarProps,
} from '@/components/ui/rich-text-editor';
import { useRichTextEditorContext } from '@/components/ui/rich-text-editor-context';

/** Ceiling for editors that are not given a field-specific `limit`. */
export const DEFAULT_CHARACTER_LIMIT = 100000;

const createExtensions = (limit: number) => [
  StarterKit.configure({
    link: { openOnClick: false },
    // Appends a paragraph after a closing list or heading on the first
    // transaction, focus included, so untouched content would count as edited.
    trailingNode: false,
  }),
  CharacterCount.configure({ limit }),
];

type UseRichTextEditorOptions = Pick<
  Partial<EditorOptions>,
  'content' | 'editable' | 'editorProps' | 'onCreate' | 'onUpdate'
> & {
  /** Most characters the document may hold; input past it is refused. */
  limit?: number;
};

/** One editor instance per component; `editable` stays in sync. */
export function useRichTextEditor({
  editable = true,
  limit = DEFAULT_CHARACTER_LIMIT,
  ...options
}: UseRichTextEditorOptions) {
  // Extensions are fixed at creation; changing `limit` needs a new editor.
  const extensions = useMemo(() => createExtensions(limit), [limit]);
  const editor = useEditor({
    ...options,
    editable,
    extensions,
    immediatelyRender: false,
  });

  useEffect(() => {
    if (editor && editor.isEditable !== editable) editor.setEditable(editable);
  }, [editor, editable]);

  return editor;
}

type UseEditorContentOptions = Partial<{
  /** Skip loading while a draft is in progress. */
  paused: boolean;
  onLoad: (editor: Editor) => void;
}>;

/** Load `content` into the editor when it changes, without emitting `update`. */
export function useEditorContent(
  editor: Nullable<Editor>,
  content: string,
  { paused = false, onLoad }: UseEditorContentOptions = {},
) {
  const loaded = useRef(content);

  useEffect(() => {
    if (!editor || paused || loaded.current === content) return;
    loaded.current = content;
    editor.commands.setContent(content, { emitUpdate: false });
    onLoad?.(editor);
  }, [editor, content, paused, onLoad]);
}

const MARKS = [
  Control.Bold,
  Control.Italic,
  Control.Underline,
  Control.Strikethrough,
];
const LINKS = [Control.Link, Control.Unlink];

export const TOOLBARS = {
  /** Marks and links: for short fields such as a note. */
  inline: [MARKS, LINKS],
  full: [
    MARKS,
    [Control.H1, Control.H2, Control.H3, Control.H4],
    [Control.BulletList, Control.OrderedList, Control.Blockquote],
    LINKS,
    [Control.Undo, Control.Redo],
  ],
} satisfies Record<string, ComponentType[][]>;

export type ToolbarPreset = keyof typeof TOOLBARS;

type EditorToolbarProps = RichTextEditorToolbarProps &
  Partial<{
    preset: ToolbarPreset;
    limit: number;
  }>;

/** Formatting toolbar for `RichTextEditor.Root`. */
export function EditorToolbar({
  preset = 'full',
  limit = DEFAULT_CHARACTER_LIMIT,
  ...props
}: EditorToolbarProps) {
  const t = useTranslations('components.textEditor');
  const { editor } = useRichTextEditorContext();
  // Re-render controls on every transaction so their active state is current.
  useEditorState({
    editor,
    selector: ({ transactionNumber }) => transactionNumber,
  });

  if (!editor) return null;

  const charsCount = editor.storage.characterCount.characters();
  const isOverLimit = charsCount >= limit;

  return (
    <RichTextEditor.Toolbar {...props}>
      {TOOLBARS[preset].map((group, groupIndex) => (
        <RichTextEditor.ControlGroup key={groupIndex}>
          {group.map((ToolbarControl, index) => (
            <ToolbarControl key={index} />
          ))}
        </RichTextEditor.ControlGroup>
      ))}
      <RichTextEditor.ControlGroup alignItems="center" marginLeft="auto">
        <Text textStyle="caption">
          <Span
            color={isOverLimit ? 'red' : 'GrayText'}
            fontWeight={isOverLimit ? 'bold' : 'normal'}
          >
            {charsCount}
          </Span>
          <Span color="GrayText"> {t('characters', { limit })}</Span>
        </Text>
      </RichTextEditor.ControlGroup>
    </RichTextEditor.Toolbar>
  );
}

/** Field value: HTML, or `''` for an empty document. */
const toValue = (editor: Editor) => (editor.isEmpty ? '' : editor.getHTML());

/**
 * A contenteditable element is not a form control, so a surrounding `Field`
 * cannot label or describe it on its own. Mirror the field's wiring onto the
 * editable element; `undefined` outside a field leaves the element untouched.
 */
function useFieldAttributes() {
  const field = useFieldContext();
  const controlId = field?.ids.control;
  const labelId = field?.ids.label;
  const describedBy = field?.ariaDescribedby;
  // The error text is linked via `aria-errormessage` (only once it renders),
  // not `aria-describedby`; read it off the props a native control would get.
  const errorMessage = field?.getInputProps()['aria-errormessage'];
  const invalid = field?.invalid;
  const required = field?.required;

  // Keyed on the values, not the context object, which is new on every render.
  return useMemo(
    () =>
      controlId && labelId
        ? {
            id: controlId,
            role: 'textbox',
            'aria-multiline': 'true',
            'aria-labelledby': labelId,
            ...(describedBy && { 'aria-describedby': describedBy }),
            ...(errorMessage && { 'aria-errormessage': errorMessage }),
            ...(invalid && { 'aria-invalid': 'true' }),
            ...(required && { 'aria-required': 'true' }),
          }
        : undefined,
    [controlId, labelId, describedBy, errorMessage, invalid, required],
  );
}

type RichTextInputProps = Omit<RichTextEditorProps, 'editor' | 'onChange'> &
  Partial<{
    /** Document as HTML; `''` when empty. */
    value: string;
    /** e.g. the field's schema `.max()`; defaults to {@link DEFAULT_CHARACTER_LIMIT}. */
    limit: number;
    toolbar: ToolbarPreset;
    onChange: (html: string) => void;
  }>;

/** Controlled rich-text field that emits HTML. */
export default function RichTextInput({
  value = '',
  limit,
  toolbar = 'full',
  disabled,
  onChange,
  ...rootProps
}: RichTextInputProps) {
  const attributes = useFieldAttributes();
  const editorProps = useMemo(() => attributes && { attributes }, [attributes]);

  const editor = useRichTextEditor({
    content: value,
    editable: !disabled,
    limit,
    editorProps,
    onUpdate: ({ editor }) => onChange?.(toValue(editor)),
  });

  // Sync an external value without re-triggering `onChange`.
  useEffect(() => {
    if (editor && toValue(editor) !== value) {
      editor.commands.setContent(value, { emitUpdate: false });
    }
  }, [editor, value]);

  // Hold the field's id until the editor mounts, so its label keeps a target.
  if (!editor) return <Box id={attributes?.id} />;

  return (
    <RichTextEditor.Root
      editor={editor}
      disabled={disabled}
      rounded="md"
      {...rootProps}
    >
      <EditorToolbar preset={toolbar} limit={limit} />
      <RichTextEditor.Content />
    </RichTextEditor.Root>
  );
}
