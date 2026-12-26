SET NAMES utf8mb4;

INSERT INTO map_features (map_id, layer, feature)
SELECT m.id, 'qr', q.feature
FROM maps m CROSS JOIN (
    SELECT '{"type": "Feature", "properties": {"kind": "qr", "Name": "Điểm QR 1"}, "geometry": {"type": "Point", "coordinates": [107.0831812871041, 17.00549569763418]}}' AS feature
    UNION ALL SELECT '{"type": "Feature", "properties": {"kind": "qr", "Name": "Điểm QR 2"}, "geometry": {"type": "Point", "coordinates": [107.0851183270258, 17.00546107035035]}}' AS feature
    UNION ALL SELECT '{"type": "Feature", "properties": {"kind": "qr", "Name": "Điểm QR 3"}, "geometry": {"type": "Point", "coordinates": [107.0866051387913, 17.00539446085968]}}' AS feature
    UNION ALL SELECT '{"type": "Feature", "properties": {"kind": "qr", "Name": "Điểm QR 4"}, "geometry": {"type": "Point", "coordinates": [107.0860531030077, 17.00542159020605]}}' AS feature
    UNION ALL SELECT '{"type": "Feature", "properties": {"kind": "qr", "Name": "Điểm QR 5"}, "geometry": {"type": "Point", "coordinates": [107.0871628199434, 17.01068705808066]}}' AS feature
    UNION ALL SELECT '{"type": "Feature", "properties": {"kind": "qr", "Name": "Điểm QR 6"}, "geometry": {"type": "Point", "coordinates": [107.0880625174051, 17.01179412686895]}}' AS feature
    UNION ALL SELECT '{"type": "Feature", "properties": {"kind": "qr", "Name": "Điểm QR 7"}, "geometry": {"type": "Point", "coordinates": [107.098287278447, 17.01598400842548]}}' AS feature
    UNION ALL SELECT '{"type": "Feature", "properties": {"kind": "qr", "Name": "Điểm QR 8"}, "geometry": {"type": "Point", "coordinates": [107.0848767404142, 17.00092729823487]}}' AS feature
    UNION ALL SELECT '{"type": "Feature", "properties": {"kind": "qr", "Name": "Điểm QR 9"}, "geometry": {"type": "Point", "coordinates": [107.0901897820267, 17.00564173670395]}}' AS feature
    UNION ALL SELECT '{"type": "Feature", "properties": {"kind": "qr", "Name": "Điểm QR 10"}, "geometry": {"type": "Point", "coordinates": [107.0913405859717, 17.0057392639916]}}' AS feature
    UNION ALL SELECT '{"type": "Feature", "properties": {"kind": "qr", "Name": "Điểm QR 11"}, "geometry": {"type": "Point", "coordinates": [107.0929342877821, 17.00588218589777]}}' AS feature
    UNION ALL SELECT '{"type": "Feature", "properties": {"kind": "qr", "Name": "Điểm QR 12"}, "geometry": {"type": "Point", "coordinates": [107.0939858186542, 17.00700460146425]}}' AS feature
    UNION ALL SELECT '{"type": "Feature", "properties": {"kind": "qr", "Name": "Điểm QR 13"}, "geometry": {"type": "Point", "coordinates": [107.0942846285565, 17.01184738290636]}}' AS feature
    UNION ALL SELECT '{"type": "Feature", "properties": {"kind": "qr", "Name": "Điểm QR 14"}, "geometry": {"type": "Point", "coordinates": [107.0926253514475, 17.01336166371877]}}' AS feature
    UNION ALL SELECT '{"type": "Feature", "properties": {"kind": "qr", "Name": "Điểm QR 15"}, "geometry": {"type": "Point", "coordinates": [107.0941788045062, 17.01527076515948]}}' AS feature
    UNION ALL SELECT '{"type": "Feature", "properties": {"kind": "qr", "Name": "Điểm QR 16"}, "geometry": {"type": "Point", "coordinates": [107.0950217664319, 17.01786385009145]}}' AS feature
    UNION ALL SELECT '{"type": "Feature", "properties": {"kind": "qr", "Name": "Điểm QR 17"}, "geometry": {"type": "Point", "coordinates": [107.0960071486159, 17.01803741336477]}}' AS feature
    UNION ALL SELECT '{"type": "Feature", "properties": {"kind": "qr", "Name": "Điểm QR 18"}, "geometry": {"type": "Point", "coordinates": [107.0810534979895, 17.00096008496032]}}' AS feature
) q
WHERE m.slug = 'comy-cuatung'
  AND NOT EXISTS (
    SELECT 1 FROM map_features f
    WHERE f.map_id = m.id AND f.layer = 'qr'
      AND JSON_EXTRACT(f.feature, '$.geometry.coordinates') = JSON_EXTRACT(q.feature, '$.geometry.coordinates')
  );
