import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { AssistantComponent } from './assistant.component';

const api = environment.apiUrl;

describe('AssistantComponent', () => {
  let fixture: ComponentFixture<AssistantComponent>;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AssistantComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AssistantComponent);
    httpMock.expectOne(`${api}/ai/status`).flush({ enabled: true });

    fixture.componentInstance.ask('Plan my week');
    httpMock.expectOne(`${api}/ai/agent`).flush({
      reply: 'Follow up with Acme.',
      actions: [
        { type: 'CreateFollowUp', applicationId: 7, roleTitle: 'AI Engineer', companyName: 'Acme', note: 'Ask for news', dueDate: '2027-01-05T00:00:00Z' }
      ]
    });
    fixture.detectChanges();
  });

  // verify() is the point of the first two tests: no request may leave before Approve is clicked.
  afterEach(() => httpMock.verify());

  function click(label: string): void {
    const buttons = [...fixture.nativeElement.querySelectorAll('.suggestion button')] as HTMLButtonElement[];
    buttons.find((button) => button.textContent?.trim() === label)!.click();
    fixture.detectChanges();
  }

  it('shows a suggestion without saving it', () => {
    expect(fixture.nativeElement.querySelector('.suggestion').textContent).toContain('Ask for news');
  });

  it('saves nothing when the suggestion is declined', () => {
    click('Decline');
    expect(fixture.nativeElement.querySelector('.suggestion').textContent).toContain('Declined');
  });

  it('saves the follow-up once approved', () => {
    click('Approve');
    const request = httpMock.expectOne(`${api}/followups`);
    expect(request.request.body).toEqual({ jobApplicationId: 7, note: 'Ask for news', dueDate: '2027-01-05T00:00:00Z' });
    request.flush({ id: 1, dueDate: '2027-01-05T00:00:00Z' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.suggestion').textContent).toContain('Saved');
  });
});
