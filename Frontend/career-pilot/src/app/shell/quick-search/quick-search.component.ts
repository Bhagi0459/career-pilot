import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { ApplicationsService } from '../../features/applications/applications.service';

interface Destination {
  label: string;
  hint: string;
  path: string;
}

const PAGES: Destination[] = [
  { label: 'Dashboard', path: '/dashboard' },
  { label: 'Board', path: '/applications/board' },
  { label: 'Add application', path: '/applications/new' },
  { label: 'Compare offers', path: '/applications/compare' },
  { label: 'Insights', path: '/insights' },
  { label: 'Interviews', path: '/interviews' },
  { label: 'Add interview', path: '/interviews/new' },
  { label: 'Follow-ups', path: '/follow-ups' },
  { label: 'Companies', path: '/companies' },
  { label: 'Recruiters', path: '/recruiters' },
  { label: 'Assistant', path: '/assistant' },
  { label: 'AI toolkit', path: '/ai-toolkit' },
  { label: 'Settings', path: '/settings' }
].map((page) => ({ ...page, hint: 'Page' }));

const MAX_RESULTS = 8;

@Component({
  selector: 'app-quick-search',
  templateUrl: './quick-search.component.html',
  styleUrl: './quick-search.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown)': 'onShortcut($event)' }
})
export class QuickSearchComponent {
  private readonly router = inject(Router);
  private readonly applicationsService = inject(ApplicationsService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  readonly query = signal('');
  readonly active = signal(0);

  readonly results = computed<Destination[]>(() => {
    const words = this.query().toLowerCase().split(/\s+/).filter(Boolean);
    const applications = this.applicationsService.allApplications().map((application) => ({
      label: `${application.roleTitle}, ${application.companyName}`,
      hint: application.status as string,
      path: `/applications/${application.id}/edit`
    }));
    // With nothing typed, pages are the useful starting list; once typing, applications come first.
    const all = words.length ? [...applications, ...PAGES] : PAGES;
    return all
      .filter((item) => words.every((word) => `${item.label} ${item.hint}`.toLowerCase().includes(word)))
      .slice(0, MAX_RESULTS);
  });

  onShortcut(event: KeyboardEvent): void {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      this.open();
    }
  }

  open(): void {
    const dialog = this.dialog().nativeElement;
    if (dialog.open) {
      return;
    }
    this.search('');
    this.applicationsService.loadAll();
    dialog.showModal();
  }

  search(text: string): void {
    this.query.set(text);
    this.active.set(0);
  }

  onKeydown(event: KeyboardEvent): void {
    const count = this.results().length;
    if (count === 0) {
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      this.active.update((index) => (index + (event.key === 'ArrowDown' ? 1 : count - 1)) % count);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      this.go(this.results()[this.active()]);
    }
  }

  go(item: Destination): void {
    this.dialog().nativeElement.close();
    void this.router.navigateByUrl(item.path);
  }
}
