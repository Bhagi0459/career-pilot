import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { JobApplication } from '../../../shared/models';
import { ApplicationBoardComponent } from './application-board.component';

const APPLICATION = {
  id: 7, roleTitle: 'AI Engineer', companyName: 'Acme', companyId: 1, status: 'Applied', appliedDate: '2026-01-01T00:00:00Z'
} as JobApplication;

describe('ApplicationBoardComponent', () => {
  let fixture: ComponentFixture<ApplicationBoardComponent>;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    // The browser runs the update a frame later; here it runs at once.
    spyOn(document, 'startViewTransition').and.callFake(((update: () => void) => update()) as never);
    TestBed.configureTestingModule({
      imports: [ApplicationBoardComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    });
    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ApplicationBoardComponent);
    httpMock.expectOne(`${environment.apiUrl}/applications/all`).flush([APPLICATION]);
    fixture.detectChanges();
  });

  afterEach(() => httpMock.verify());

  const cardsIn = (status: string) => fixture.nativeElement.querySelectorAll(`[aria-label="${status}"] .board-card`).length;

  function moveToOffer() {
    const select: HTMLSelectElement = fixture.nativeElement.querySelector('.board-card select');
    select.value = 'Offer';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    return httpMock.expectOne(`${environment.apiUrl}/applications/7/status`);
  }

  it('moves the card at once and saves only the status', () => {
    const request = moveToOffer();

    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({ status: 'Offer' });
    expect(cardsIn('Offer')).toBe(1);
    request.flush(null);
    fixture.detectChanges();
    expect(cardsIn('Offer')).toBe(1);
    expect(fixture.nativeElement.querySelector('.fly-by').textContent).toContain('Offer from Acme');
  });

  it('puts the card back and says so when saving fails', () => {
    moveToOffer().flush(null, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();

    expect(cardsIn('Applied')).toBe(1);
    expect(cardsIn('Offer')).toBe(0);
    expect(fixture.nativeElement.querySelector('[role=alert]')).not.toBeNull();
  });
});
