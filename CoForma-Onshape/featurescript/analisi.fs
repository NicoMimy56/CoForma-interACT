// CoForma · misure del Part Studio, eseguite da server.js con l'API «Evaluate FeatureScript».
// Scrive una riga per spigolo e una per faccia dei solidi; server.js le legge dalla console.
//   E|id|convessità|lunghezza mm|facce adiacenti
//   F|id|tipo superficie|area mm²[|raggio mm|hole o boss|asse x,y,z|origine x,y,z mm]
function(context is Context, queries) {
  var solids = qBodyType(qEverything(EntityType.BODY), BodyType.SOLID);
  for (var e in evaluateQuery(context, qOwnedByBody(solids, EntityType.EDGE)))
  {
    var conv = try silent(evEdgeConvexity(context, { "edge" : e }));
    var len = evLength(context, { "entities" : e }) / millimeter;
    var ids = [];
    for (var f in evaluateQuery(context, qAdjacent(e, AdjacencyType.EDGE, EntityType.FACE)))
      ids = append(ids, transientQueriesToStrings(f));
    println("E|" ~ transientQueriesToStrings(e) ~ "|" ~ conv ~ "|" ~ roundToPrecision(len, 3) ~ "|" ~ join(ids, ","));
  }
  for (var f in evaluateQuery(context, qOwnedByBody(solids, EntityType.FACE)))
  {
    var s = evSurfaceDefinition(context, { "face" : f });
    var area = evArea(context, { "entities" : f }) / (millimeter * millimeter);
    var row = "F|" ~ transientQueriesToStrings(f) ~ "|" ~ s.surfaceType ~ "|" ~ roundToPrecision(area, 3);
    if (s.surfaceType == SurfaceType.CYLINDER)
    {
      // Foro se la normale uscente punta verso l'asse
      var tp = evFaceTangentPlane(context, { "face" : f, "parameter" : vector(0.5, 0.5) });
      var toAxis = project(line(s.coordSystem.origin, s.coordSystem.zAxis), tp.origin) - tp.origin;
      var kind = dot(toAxis, tp.normal) > 0 ? "hole" : "boss";
      var z = s.coordSystem.zAxis;
      var o = s.coordSystem.origin;
      row = row ~ "|" ~ roundToPrecision(s.radius / millimeter, 3) ~ "|" ~ kind
          ~ "|" ~ roundToPrecision(z[0], 4) ~ "," ~ roundToPrecision(z[1], 4) ~ "," ~ roundToPrecision(z[2], 4)
          ~ "|" ~ roundToPrecision(o[0] / millimeter, 3) ~ "," ~ roundToPrecision(o[1] / millimeter, 3) ~ "," ~ roundToPrecision(o[2] / millimeter, 3);
    }
    println(row);
  }
  return 0;
}
