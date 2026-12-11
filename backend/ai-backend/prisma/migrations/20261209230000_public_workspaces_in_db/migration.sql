BEGIN;
ALTER TABLE workspaces ADD COLUMN slug TEXT, ADD COLUMN "publicOrder" INTEGER NOT NULL DEFAULT 1000;
CREATE UNIQUE INDEX workspaces_slug_key ON workspaces(slug);
ALTER TABLE assets ADD COLUMN "processingStatus" TEXT NOT NULL DEFAULT 'unprocessed', ADD COLUMN "processingError" TEXT, ADD COLUMN "processingAt" TIMESTAMP(3), ADD COLUMN "contentHash" TEXT, ADD COLUMN "processedUrl" TEXT;

-- One-time initial data. Runtime catalogue reads never import a source-code list.
CREATE TEMP TABLE initial_public_catalogue (slug TEXT PRIMARY KEY, name TEXT, url TEXT, description TEXT, category TEXT, thumbnail TEXT, publisher TEXT, license TEXT, license_url TEXT, ordering INTEGER) ON COMMIT DROP;
INSERT INTO initial_public_catalogue VALUES
('renewable-energy','Renewable energy','https://en.wikipedia.org/wiki/Renewable_energy','Explore how renewable resources can supply energy.','Environment','assets/photos/public/renewable.webp','Wikipedia contributors','CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/',0),
('sustainable-fashion','Sustainable fashion','https://en.wikipedia.org/wiki/Sustainable_fashion','Explore the environmental and social questions behind clothing.','Fashion','assets/photos/public/fashion.webp','Wikipedia contributors','CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/',1),
('munich','Munich','https://en.wikivoyage.org/wiki/Munich','Explore a travel guide to Munich and its neighbourhoods.','Travel','assets/photos/public/munich.webp','Wikivoyage contributors','CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/',2),
('introduction','JavaScript introduction','https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Introduction','Start with the language and its place on the web.','Programming','assets/photos/public/programming.webp','Mozilla Contributors','CC BY-SA 2.5 or later','https://creativecommons.org/licenses/by-sa/2.5/',3),
('what-is-ml','What is machine learning?','https://developers.google.com/machine-learning/intro-to-ml/what-is-ml','Explore an introduction to learning patterns from data.','AI','assets/photos/public/ai.webp','Google','CC BY 4.0','https://creativecommons.org/licenses/by/4.0/',4),
('photography','Photography','https://en.wikipedia.org/wiki/Photography','Explore the practice and technology of making photographs.','Hobby','assets/photos/public/photography.webp','Wikipedia contributors','CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/',5),
('biodiversity','Biodiversity','https://en.wikipedia.org/wiki/Biodiversity','Discover the variety of life and the ecosystems it forms.','Environment','assets/photos/public/biodiversity.webp','Wikipedia contributors','CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/',6),
('textile-recycling','Textile recycling','https://en.wikipedia.org/wiki/Textile_recycling','Discover how used fabrics can enter another material cycle.','Fashion','assets/photos/public/textiles.webp','Wikipedia contributors','CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/',7),
('bavaria','Bavaria','https://en.wikivoyage.org/wiki/Bavaria','Discover destinations and travel ideas across Bavaria.','Travel','assets/photos/public/bavaria.webp','Wikivoyage contributors','CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/',8),
('functions','Functions','https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Functions','Explore how JavaScript functions organise reusable behaviour.','Programming','assets/photos/public/programming.webp','Mozilla Contributors','CC BY-SA 2.5 or later','https://creativecommons.org/licenses/by-sa/2.5/',9),
('supervised','Supervised learning','https://developers.google.com/machine-learning/intro-to-ml/supervised','Discover how labelled examples support model training.','AI','assets/photos/public/ai.webp','Google','CC BY 4.0','https://creativecommons.org/licenses/by/4.0/',10),
('gardening','Gardening','https://en.wikipedia.org/wiki/Gardening','Discover the cultivation of plants in a garden.','Hobby','assets/photos/public/gardening.webp','Wikipedia contributors','CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/',11),
('circular-economy','Circular economy','https://en.wikipedia.org/wiki/Circular_economy','Explore approaches to reuse, repair and resource circulation.','Environment','assets/photos/public/circular.webp','Wikipedia contributors','CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/',12),
('slow-fashion','Slow fashion','https://en.wikipedia.org/wiki/Slow_fashion','Explore a more considered approach to making and buying clothes.','Fashion','assets/photos/public/fashion.webp','Wikipedia contributors','CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/',13),
('switzerland','Switzerland','https://en.wikivoyage.org/wiki/Switzerland','Explore a country guide to Switzerland.','Travel','assets/photos/public/switzerland.webp','Wikivoyage contributors','CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/',14),
('using-promises','Using promises','https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Using_promises','Explore an approach to asynchronous JavaScript operations.','Programming','assets/photos/public/programming.webp','Mozilla Contributors','CC BY-SA 2.5 or later','https://creativecommons.org/licenses/by-sa/2.5/',15),
('linear-regression','Linear regression','https://developers.google.com/machine-learning/crash-course/linear-regression','Explore a foundational method for predicting numeric values.','AI','assets/photos/public/ai.webp','Google','CC BY 4.0','https://creativecommons.org/licenses/by/4.0/',16),
('origami','Origami','https://en.wikipedia.org/wiki/Origami','Explore the craft of turning folded paper into forms.','Hobby','assets/photos/public/origami.webp','Wikipedia contributors','CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/',17);

-- Reuse an existing public workspace/source with the exact original URL where possible.
DO $$
DECLARE seed RECORD; workspace_id TEXT; source_id TEXT;
BEGIN
 FOR seed IN SELECT * FROM initial_public_catalogue ORDER BY ordering LOOP
  SELECT w.id INTO workspace_id FROM workspaces w WHERE w."isPublic"=true AND (w.slug=seed.slug OR (w.slug IS NULL AND EXISTS (SELECT 1 FROM assets a WHERE a."workspaceId"=w.id AND a."isPublic"=true AND a.url=seed.url))) ORDER BY w."createdAt",w.id LIMIT 1;
  IF workspace_id IS NULL THEN
   workspace_id := md5('public-workspace:'||seed.slug)::uuid::text;
   INSERT INTO workspaces(id,name,description,category,thumbnail,slug,"publicOrder","isPublic","updatedAt") VALUES(workspace_id,seed.name,seed.description,seed.category,seed.thumbnail,seed.slug,seed.ordering,true,NOW());
  ELSE
   UPDATE workspaces SET slug=seed.slug,"publicOrder"=seed.ordering WHERE id=workspace_id;
  END IF;
  SELECT a.id INTO source_id FROM assets a WHERE a."workspaceId"=workspace_id AND a."isPublic"=true AND a.type='url' AND a.url=seed.url ORDER BY a."createdAt",a.id LIMIT 1;
  IF source_id IS NULL THEN
   source_id := md5('public-asset:'||seed.slug)::uuid::text;
   INSERT INTO assets(id,name,type,url,"workspaceId","isPublic","sourcePublisher","sourceLicense","sourceLicenseUrl","updatedAt") VALUES(source_id,seed.name,'url',seed.url,workspace_id,true,seed.publisher,seed.license,seed.license_url,NOW());
  ELSE
   UPDATE assets SET "sourcePublisher"=COALESCE("sourcePublisher",seed.publisher),"sourceLicense"=COALESCE("sourceLicense",seed.license),"sourceLicenseUrl"=COALESCE("sourceLicenseUrl",seed.license_url) WHERE id=source_id;
  END IF;
 END LOOP;
END $$;

-- Preserve every previously prepared snapshot, including entries added directly in Studio.
DO $$
DECLARE snapshot RECORD; workspace_id TEXT; source_id TEXT;
BEGIN
 FOR snapshot IN SELECT * FROM public_sources LOOP
  SELECT id INTO workspace_id FROM workspaces WHERE "isPublic"=true AND slug=snapshot.slug;
  IF workspace_id IS NULL THEN
   workspace_id := md5('public-workspace:'||snapshot.slug)::uuid::text;
   INSERT INTO workspaces(id,name,slug,"isPublic","updatedAt") VALUES(workspace_id,COALESCE(snapshot.title,snapshot.slug),snapshot.slug,true,NOW());
  END IF;
  SELECT id INTO source_id FROM assets WHERE "workspaceId"=workspace_id AND "isPublic"=true AND type='url' ORDER BY "createdAt",id LIMIT 1;
  IF source_id IS NULL THEN
   source_id := md5('public-asset:'||snapshot.slug)::uuid::text;
   INSERT INTO assets(id,name,type,url,"workspaceId","isPublic","updatedAt") VALUES(source_id,COALESCE(snapshot.title,snapshot.slug),'url',snapshot."finalUrl",workspace_id,true,NOW());
  END IF;
  UPDATE assets SET "processedUrl"=url,"sourceTitle"=snapshot.title,"finalUrl"=snapshot."finalUrl","extractedText"=snapshot."extractedText","fetchedAt"=snapshot."fetchedAt","summaryCache"=snapshot.summary,"summaryCacheKey"=snapshot."summaryKey","summaryCachedAt"=CASE WHEN snapshot.summary IS NOT NULL THEN snapshot."updatedAt" ELSE NULL END,"contentHash"=snapshot."contentHash","processingStatus"=snapshot.status,"processingError"=snapshot."errorCode","processingAt"=snapshot."processingAt" WHERE id=source_id;
 END LOOP;
END $$;
-- Removal happens only after successful transactional data transfer.
DROP TABLE public_sources;
COMMIT;
