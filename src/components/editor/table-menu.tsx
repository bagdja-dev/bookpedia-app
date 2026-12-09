'use client';

import { useEditorState, type Editor } from '@tiptap/react';
import {
  BetweenHorizontalEnd,
  BetweenHorizontalStart,
  BetweenVerticalEnd,
  BetweenVerticalStart,
  ChevronDown,
  Columns3,
  PanelLeft,
  PanelTop,
  Rows3,
  SquareDashed,
  Table as TableIcon,
  TableCellsMerge,
  TableCellsSplit,
  Trash2,
  type LucideIcon,
} from 'lucide-react';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

interface TableAction {
  label: string;
  icon: LucideIcon;
  run: (editor: Editor) => boolean;
  /** Dicek lewat `editor.can()` — item dinonaktifkan bila perintah tidak bisa dijalankan di seleksi saat ini. */
  canKey?: 'mergeCells' | 'splitCell';
  destructive?: boolean;
}

const GROUPS: Array<{ label: string; actions: TableAction[] }> = [
  {
    label: 'Baris',
    actions: [
      { label: 'Tambah baris di atas', icon: BetweenHorizontalStart, run: (e) => e.chain().focus().addRowBefore().run() },
      { label: 'Tambah baris di bawah', icon: BetweenHorizontalEnd, run: (e) => e.chain().focus().addRowAfter().run() },
      { label: 'Hapus baris', icon: Rows3, run: (e) => e.chain().focus().deleteRow().run(), destructive: true },
    ],
  },
  {
    label: 'Kolom',
    actions: [
      { label: 'Tambah kolom di kiri', icon: BetweenVerticalStart, run: (e) => e.chain().focus().addColumnBefore().run() },
      { label: 'Tambah kolom di kanan', icon: BetweenVerticalEnd, run: (e) => e.chain().focus().addColumnAfter().run() },
      { label: 'Hapus kolom', icon: Columns3, run: (e) => e.chain().focus().deleteColumn().run(), destructive: true },
    ],
  },
  {
    label: 'Sel',
    actions: [
      { label: 'Gabungkan sel', icon: TableCellsMerge, run: (e) => e.chain().focus().mergeCells().run(), canKey: 'mergeCells' },
      { label: 'Pisahkan sel', icon: TableCellsSplit, run: (e) => e.chain().focus().splitCell().run(), canKey: 'splitCell' },
    ],
  },
  {
    label: 'Judul',
    actions: [
      { label: 'Baris judul (atas)', icon: PanelTop, run: (e) => e.chain().focus().toggleHeaderRow().run() },
      { label: 'Kolom judul (kiri)', icon: PanelLeft, run: (e) => e.chain().focus().toggleHeaderColumn().run() },
      { label: 'Jadikan/lepas sel judul', icon: SquareDashed, run: (e) => e.chain().focus().toggleHeaderCell().run() },
    ],
  },
];

/**
 * Menu operasi tabel di toolbar editor Chapter. Gabungkan sel: seret kursor
 * melintasi beberapa sel (atau Shift+klik) dulu, lalu pilih "Gabungkan sel".
 * Atribut `colspan`/`rowspan` sudah diizinkan sanitizer API.
 */
export function TableMenu({ editor, disabled }: { editor: Editor; disabled: boolean }) {
  const can = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      mergeCells: current.can().mergeCells(),
      splitCell: current.can().splitCell(),
    }),
  });

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        disabled={disabled}
        // Jangan ambil fokus dari editor — seleksi sel (CellSelection) harus tetap utuh.
        onMouseDown={(event) => event.preventDefault()}
        className="flex min-w-[2rem] items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40"
        title="Operasi tabel"
      >
        <TableIcon className="h-3.5 w-3.5" />
        Tabel
        <ChevronDown className="h-3 w-3" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-60" onCloseAutoFocus={(event) => event.preventDefault()}>
        {GROUPS.map((group, index) => (
          <div key={group.label}>
            {index > 0 && <DropdownMenuSeparator />}
            <DropdownMenuLabel className="text-xs text-muted-foreground">{group.label}</DropdownMenuLabel>
            {group.actions.map((action) => {
              const Icon = action.icon;
              const enabled = action.canKey ? can[action.canKey] : true;
              return (
                <DropdownMenuItem
                  key={action.label}
                  disabled={!enabled}
                  variant={action.destructive ? 'destructive' : 'default'}
                  onSelect={() => action.run(editor)}
                >
                  <Icon />
                  {action.label}
                </DropdownMenuItem>
              );
            })}
            {group.label === 'Sel' && !can.mergeCells && !can.splitCell && (
              <p className="px-2 pb-1.5 text-[11px] leading-snug text-muted-foreground">
                Seret kursor melintasi beberapa sel untuk menggabungkan.
              </p>
            )}
          </div>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onSelect={() => editor.chain().focus().deleteTable().run()}>
          <Trash2 />
          Hapus tabel
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
