"""Corrections by eye for the traced colony (picture frame, metres).
FIX: (what, x, z[, floors])  B = built, O = open plot, G = green, F = other number of floors, X = drop.   HAND: buildings that need an exact outline (schools, temples, halls)."""
FIX=[('B',47,3646,1),('F',4,3582,1),('B',-138,3759,1),('O',120,3776),('O',118,3791),('O',120,3762)]
def B(x0,z0,x1,z1,s=0,**k): return dict(p=[(x0,z0),(x1,z0-s),(x1,z1-s),(x0,z1)],**k)
SCH='#e8d9b5'
HAND=[
 # Shri Chotu Ram Heritage School: long wing with solar panels, courtyard block still without a roof
 B(133,3761,144.6,3780,h=10.2,floors=3,kind='school',roof=0,tint=SCH),B(132.6,3780.2,143.4,3817,h=10.2,floors=3,kind='school',roof=0,tint=SCH,name='Shri Chotu Ram Heritage School'),B(148.6,3771,161,3798,h=8.6,floors=2,kind='construction',roof=0),B(161.2,3771,178,3781,h=8.6,floors=2,kind='construction',roof=0),
 # TCM Public School Nangal Kheri
 B(430,3670,443,3719,h=7.4,floors=2,kind='school',roof=0,tint='#e6dcc8',name='TCM Public School Nangal Kheri'),B(443.2,3670,456,3678,h=7.4,floors=2,kind='school',roof=0,tint='#e6dcc8'),B(456.2,3671,465,3687,h=7.4,floors=2,kind='school',roof=0,tint='#e6dcc8'),B(397,3669,406,3703,h=7.4,floors=2,kind='school',roof=0,tint='#e6dcc8'),B(406.2,3697,414,3703,h=7.4,floors=2,kind='school',roof=0,tint='#e6dcc8'),B(398,3711.6,415,3720.6,h=4.2,floors=1,kind='shed',roof=1),
 # Max Worth School, the long hall south of it
 B(-392,3494,-358,3500.6,h=7.2,floors=2,kind='school',roof=0,tint='#e4e0d2',name='Max Worth School'),B(-382,3528,-334,3540,h=5.4,floors=1,kind='factory',roof=2),B(-390,3529,-382.2,3538,h=4.4,floors=1,kind='shed',roof=1),
 # large U-shaped building with an inner court (use unknown)
 B(-104,3396,-71.6,3405,h=7.2,floors=2,kind='office',roof=0),B(-71.4,3396,-52,3407,h=7.2,floors=2,kind='office',roof=0),B(-61,3407.2,-52,3416.8,h=7.2,floors=2,kind='office',roof=0),B(-100,3416,-52,3425.6,h=7.2,floors=2,kind='office',roof=0),B(-104,3405.2,-92,3410,h=7.2,floors=2,kind='office',roof=0),
 # Ayaachi foundation, halls with blue and green sheet roofs seen in the picture
 B(152,3862.4,167.4,3876,h=6.2,floors=1,kind='factory',roof=1),B(153,3876.2,166,3889,h=4.2,floors=1,kind='office',roof=0),B(148,3823,156.4,3850,h=6,floors=1,kind='factory',roof=1),B(-236,3830,-217,3858,h=6.4,floors=1,kind='factory',roof=1),B(-301,3777,-285.6,3798,h=6.2,floors=1,kind='factory',roof=1),B(-342,3745,-331,3758,h=5.4,floors=1,kind='factory',roof=1),B(-365,3194,-356,3212,h=5.4,floors=1,kind='factory',roof=1),B(-326,3194,-317,3212,h=5.4,floors=1,kind='factory',roof=1),
 B(57,4297,71,4322,h=6.4,floors=1,kind='factory',roof=2),B(88,4297,105,4322,h=6.4,floors=1,kind='factory',roof=2),B(188,4284,219,4323,h=7.2,floors=2,kind='office',roof=0),B(-194,3970,-149,3981,h=4.4,floors=1,kind='factory',roof=6),
 # temples: the spires are visible from above, their exact shape is not
 B(-352,3142.4,-346,3148.4,h=4.4,floors=1,kind='temple',roof=0,name='Shiv Mandir Hanuman Ji Mandir'),B(442.4,3409.4,450.2,3417.2,h=4.6,floors=1,kind='temple',roof=0,tint='#d98a5a',name='NFL Hari Temple'),B(450.6,3394,461.6,3412.4,h=4.8,floors=1,kind='office',roof=0,tint='#efe6d2'),B(458,3385.6,464,3393.6,h=3.4,floors=1,kind='shed',roof=0,tint='#efe6d2'),
 B(-53,2966,-45,2974.6,h=5,floors=1,kind='gurudwara',roof=5,name='Gurudwara Kanya Pathshala'),B(-76,2964,-54,2979,h=7.2,floors=2,kind='school',roof=0,tint='#ece7dc'),B(-66,2999.4,-58,3008.4,h=6.6,floors=1,kind='factory',roof=1),B(-57.8,2998,-46.4,3008.6,h=7.2,floors=2,kind='school',roof=0,tint='#f0ede6'),
 B(-172,3040,-162.4,3049.4,h=4.8,floors=1,kind='temple',roof=0,name='Shri Khatu Shyam Niwas Dham'),
 dict(p=[(-327.4,3694),(-319.6,3694),(-316.6,3698),(-316.8,3710),(-320,3713),(-326.6,3711.6)],h=9.8,floors=3,kind='construction',roof=0),
 # white farm villa in the fields
 dict(p=[(353.4,3410),(384,3412),(388.6,3418),(390.4,3422),(390,3428),(383.4,3428.6),(382.6,3438),(350.6,3436.6)],h=7.4,floors=2,kind='house',roof=6,tint='#f2efe8')]
