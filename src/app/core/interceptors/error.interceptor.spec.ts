import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { TokenService } from '../auth/token.service';
import { authInterceptor } from './auth.interceptor';
import { errorInterceptor } from './error.interceptor';

/** The real one keeps the tokens in localStorage, which not every test environment has. */
class MemoryTokens {
  accessToken: string | null = 'old';
  refreshToken: string | null = 'r1';
  displayName: string | null = null;
  setTokens(access: string, refresh: string): void { this.accessToken = access; this.refreshToken = refresh; }
  hasValidAccess(): boolean { return !!this.accessToken; }
  clear(): void { this.accessToken = this.refreshToken = null; }
}

describe('errorInterceptor login renewal', () => {
  let http: HttpTestingController;
  let client: HttpClient;
  let tokens: TokenService;
  const expired = { status: 401, statusText: 'Unauthorized' };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [
      provideHttpClient(withInterceptors([authInterceptor, errorInterceptor])), provideHttpClientTesting(), provideRouter([]),
      { provide: TokenService, useClass: MemoryTokens }] });
    http = TestBed.inject(HttpTestingController);
    client = TestBed.inject(HttpClient);
    tokens = TestBed.inject(TokenService);
  });
  afterEach(() => { http.verify(); });

  it('renews once for several requests that expire together, also for one that answers later', () => {
    const got: string[] = [];
    ['a', 'b', 'c'].forEach((u) => client.get('/x/' + u).subscribe(() => got.push(u)));
    const late = http.expectOne('/x/c');
    http.expectOne('/x/a').flush({}, expired);
    http.expectOne('/x/b').flush({}, expired);

    http.expectOne((r) => r.url.endsWith('/auth/refresh')).flush({ success: true, data: { accessToken: 'new', refreshToken: 'r2' } });
    for (const u of ['/x/a', '/x/b']) {
      const again = http.expectOne(u);
      expect(again.request.headers.get('Authorization')).toBe('Bearer new');
      again.flush({});
    }
    late.flush({}, expired);
    http.expectOne('/x/c').flush({});

    expect(got).toEqual(['a', 'b', 'c']);
    expect(tokens.refreshToken).toBe('r2');
  });

  it('signs out when the renewal is refused, and can renew again after the next login', () => {
    client.get('/x/a').subscribe();
    http.expectOne('/x/a').flush({}, expired);
    http.expectOne((r) => r.url.endsWith('/auth/refresh')).flush({}, expired);
    expect(tokens.accessToken).toBeNull();

    tokens.setTokens('old2', 'r3');
    client.get('/x/b').subscribe();
    http.expectOne('/x/b').flush({}, expired);
    http.expectOne((r) => r.url.endsWith('/auth/refresh')).flush({ success: true, data: { accessToken: 'n', refreshToken: 'r4' } });
    http.expectOne('/x/b').flush({});
  });

  it('keeps the customer signed in when only the replayed request fails', () => {
    let failed = false;
    client.get('/x/a').subscribe({ error: () => { failed = true; } });
    http.expectOne('/x/a').flush({}, expired);
    http.expectOne((r) => r.url.endsWith('/auth/refresh')).flush({ success: true, data: { accessToken: 'new', refreshToken: 'r2' } });
    http.expectOne('/x/a').flush({}, { status: 422, statusText: 'Unprocessable' });
    expect(failed).toBe(true);
    expect(tokens.accessToken).toBe('new');
  });
});
