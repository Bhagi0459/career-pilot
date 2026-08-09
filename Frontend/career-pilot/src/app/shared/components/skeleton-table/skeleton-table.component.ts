import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-skeleton-table',
  standalone: true,
  templateUrl: './skeleton-table.component.html',
  styleUrl: './skeleton-table.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SkeletonTableComponent {
  // Every list page's table.data-table has a different column count, so this renders as many
  // shimmering <td> cells per row as the real table will have, at the same widths a typical row
  // actually needs (see `widths`) - close enough to the real layout that the skeleton doesn't
  // visibly "jump" once the actual data replaces it.
  readonly columns = input.required<number>();
  readonly rows = input(5);

  protected get rowIndexes(): number[] {
    return Array.from({ length: this.rows() }, (_, i) => i);
  }

  protected get columnIndexes(): number[] {
    return Array.from({ length: this.columns() }, (_, i) => i);
  }

  // Cycles through a few widths so cells don't look like a uniform, obviously-fake grid of
  // identical bars - real text (a company name, a role title) never lines up that neatly.
  protected widthFor(columnIndex: number): string {
    const widths = ['85%', '60%', '70%', '45%', '55%'];
    return widths[columnIndex % widths.length];
  }
}
