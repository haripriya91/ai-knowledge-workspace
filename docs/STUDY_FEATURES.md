# Documents, notes and conversations

## Sources

PDF, DOCX and UTF-8 TXT uploads and pasted text share the authorised extraction/study pipeline. Uploaded originals use private S3 storage; extracted text and source metadata use PostgreSQL. Files are limited to 5 MB; document/pasted-text extraction to 120000 characters; PDFs to 100 pages. DOCX archive expansion and XML parsing are bounded. OCR, legacy DOC and macros are unsupported.

Imported public HTTPS article snapshots use the same study tools with separate URL safeguards and a 600000-character extraction limit. Every new AI request is independently checked against the configured token allowance.

## Notes

The Notes button opens a drawer for private source-specific notes. Users can create, edit, pin, colour and delete notes. Notes persist after refresh, remain scoped to their owner and are not automatically included in AI prompts. Replacing a source preserves notes with their source-version association.

## Conversations

Chat messages persist per user, source and version. Refresh restores saved messages. New questions use a bounded selection of completed database turns; client-provided history is not trusted. Source replacement/editing separates the current conversation from read-only earlier versions. Clear/delete operations remove the selected conversation content without deleting notes.

## Study area

Expand/Restore and Escape preserve active study state. The composer remains visible while long messages scroll internally. Generation continues when the study area expands. Source switching clears source-specific transient output instead of showing the previous source's content.

## Verification

Exercise upload/paste, preview, source switching, replacement, summary reuse, chat restore/clear and note lifecycle with two accounts. Confirm that the second account cannot read another user's source, notes, chat or cached AI outputs. Test cancellation, duplicate request IDs and concurrent source changes. Configure a separate database and sufficient test allowances for automated integration tests.
