SET NAMES utf8mb4;
START TRANSACTION;

-- Chỉ sửa đầu đường 259 nếu vẫn còn tọa độ cũ.
UPDATE map_features f JOIN maps m ON m.id = f.map_id
SET f.feature = JSON_SET(f.feature, '$.geometry.coordinates[1]',
    JSON_ARRAY(107.09288970303561, 17.015784289473157))
WHERE m.slug = 'comy-cuatung' AND f.layer = 'line'
  AND JSON_UNQUOTE(JSON_EXTRACT(f.feature, '$.properties.kind')) = 'street'
  AND JSON_UNQUOTE(JSON_EXTRACT(f.feature, '$.properties.Name')) = 'Đường 259'
  AND JSON_CONTAINS(f.feature, '[107.0928665953801, 17.01563009324416]', '$.geometry.coordinates[1]');

-- Bỏ qua đường đã có cùng tên trong lớp street của bản đồ.
INSERT INTO map_features (map_id, layer, feature)
SELECT m.id, 'line', s.feature
FROM maps m
CROSS JOIN (
    SELECT '{"type": "Feature", "properties": {"kind": "street", "Name": "Đường nhà 292"}, "geometry": {"type": "LineString", "coordinates": [[107.095045927181, 17.01754246730881], [107.0958620269612, 17.01762356851792]]}}' AS feature
    UNION ALL
    SELECT '{"type": "Feature", "properties": {"kind": "street", "Name": "Đường nhà 321"}, "geometry": {"type": "LineString", "coordinates": [[107.0951076306815, 17.01652816386933], [107.0958236475317, 17.01640585733224]]}}' AS feature
    UNION ALL
    SELECT '{"type": "Feature", "properties": {"kind": "street", "Name": "Đường 574"}, "geometry": {"type": "LineString", "coordinates": [[107.096013206264, 17.01807179828002], [107.0960408028753, 17.01775793763172], [107.0959657989017, 17.01749425979284], [107.0959506889045, 17.01724793274994]]}}' AS feature
    UNION ALL
    SELECT '{"type": "Feature", "properties": {"kind": "street", "Name": "Đường 268"}, "geometry": {"type": "LineString", "coordinates": [[107.0939970243425, 17.01702710484566], [107.0951238596929, 17.01712176405629]]}}' AS feature
    UNION ALL
    SELECT '{"type": "Feature", "properties": {"kind": "street", "Name": "Đường 259"}, "geometry": {"type": "LineString", "coordinates": [[107.0929584132499, 17.01624278929516], [107.09288970303561, 17.015784289473157]]}}' AS feature
) s
WHERE m.slug = 'comy-cuatung'
  AND NOT EXISTS (
    SELECT 1 FROM map_features f
    WHERE f.map_id = m.id AND f.layer = 'line'
      AND JSON_UNQUOTE(JSON_EXTRACT(f.feature, '$.properties.kind')) = 'street'
      AND JSON_UNQUOTE(JSON_EXTRACT(f.feature, '$.properties.Name')) =
          JSON_UNQUOTE(JSON_EXTRACT(s.feature, '$.properties.Name'))
  );

COMMIT;

SELECT JSON_UNQUOTE(JSON_EXTRACT(f.feature, '$.properties.Name')) AS ten_duong
FROM map_features f JOIN maps m ON m.id = f.map_id
WHERE m.slug = 'comy-cuatung' AND f.layer = 'line'
  AND JSON_UNQUOTE(JSON_EXTRACT(f.feature, '$.properties.kind')) = 'street';
