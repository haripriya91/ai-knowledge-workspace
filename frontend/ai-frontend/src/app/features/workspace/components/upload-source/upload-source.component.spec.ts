import { TestBed } from '@angular/core/testing';
import { UploadSourceComponent } from './upload-source.component';
describe('Document input dialog', () => {
  it('submits pasted text without manufacturing a file', () => {
    const fixture = TestBed.createComponent(UploadSourceComponent);
    fixture.detectChanges();
    const page = fixture.componentInstance;
    const send = spyOn(page.upload, 'emit');
    page.mode = 'text';
    page.text = 'Notes in English, Deutsch and മലയാളം.';
    page.name = 'My reading';
    page.submit();
    expect(send).toHaveBeenCalledWith({ name: 'My reading', text: page.text });
    expect(send.calls.mostRecent().args[0]?.file).toBeUndefined();
    fixture.destroy();
  });
  it('rejects empty or oversized pasted text', () => {
    const fixture = TestBed.createComponent(UploadSourceComponent);
    fixture.detectChanges();
    const page = fixture.componentInstance;
    const send = spyOn(page.upload, 'emit');
    page.mode = 'text';
    page.text = '  ';
    page.submit();
    page.text = 'a'.repeat(120001);
    page.submit();
    expect(send).not.toHaveBeenCalled();
    fixture.destroy();
  });
  it('submits a public HTTPS article URL separately from files and pasted text', () => {
    const fixture = TestBed.createComponent(UploadSourceComponent); fixture.detectChanges();
    const page=fixture.componentInstance, send=spyOn(page.upload,'emit');
    page.mode='url';page.url='https://example.com/article';page.submit();
    expect(send).toHaveBeenCalledWith({name:'',url:page.url});
    for(const url of ['http://example.com','https://user:pass@example.com','invalid']){page.url=url;page.submit();}
    expect(send).toHaveBeenCalledTimes(1);fixture.destroy();
  });
  it('accepts supported document extensions and rejects legacy DOC', () => {
    const fixture = TestBed.createComponent(UploadSourceComponent);
    fixture.detectChanges();
    const page = fixture.componentInstance;
    for (const name of ['reading.pdf', 'reading.docx', 'reading.txt']) {
      page.onFileChange({
        target: { files: [new File(['content'], name)] },
      } as unknown as Event);
      expect(page.file?.name).toBe(name);
    }
    page.onFileChange({
      target: { files: [new File(['content'], 'reading.doc')] },
    } as unknown as Event);
    expect(page.file).toBeNull();
    fixture.destroy();
  });
});
