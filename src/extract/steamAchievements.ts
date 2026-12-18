// Steam's achievement names and descriptions (English). The game files only hold internal ids, so
// these come from Steam's local schema cache (appcache/stats/UserGameStatsSchema_2186680.bin),
// read on 2026-10-30 (136 to 155 on 2026-12-18). Keyed by Steam API name, which matches `SteamId` on the game's
// AchievementData blueprints. Edit by hand when new achievements ship.
export const STEAM_ACHIEVEMENTS: Record<
  string,
  { name: string; description: string; hidden: boolean }
> = {
  "02_TheIntrigue": {
    name: "Conspiracy",
    description: "You completed the Prologue.",
    hidden: false,
  },
  "03_TheStolenStar": {
    name: "Stolen Star",
    description: "You completed Chapter 1.",
    hidden: false,
  },
  "04_TheTradeEmpire": {
    name: "Trade Empire",
    description: "You completed Chapter 2.",
    hidden: false,
  },
  "05_TheComorraghSurvivors": {
    name: "Commorragh Survivors ",
    description: "You completed Chapter 3.",
    hidden: false,
  },
  "06_TheExpanseCalamity": {
    name: "Expanse Calamity",
    description: "You completed Chapter 4.",
    hidden: false,
  },
  "07_TheGrandFinale": {
    name: "Grand Finale",
    description: "You finished the game.",
    hidden: false,
  },
  "08_TheEmperorsHand": {
    name: "The Emperor's Servant",
    description:
      "You became a Votary (Dogmatic) and completed the game on Daring difficulty or above.",
    hidden: false,
  },
  "09_TheMercifulSoul": {
    name: "Merciful Soul",
    description:
      "You became a Votary (Iconoclast) and completed the game on Daring difficulty or above.",
    hidden: false,
  },
  "10_TheChaosIncarnate": {
    name: "Chaos Incarnate",
    description:
      "You became a Votary (Heretical) and completed the game on Daring difficulty or above.",
    hidden: false,
  },
  "11_OvercomeAndOverpower": {
    name: "Overcome and Overpower",
    description: "You completed the game on Daring difficulty or above.",
    hidden: false,
  },
  "12_TooFastToDie": {
    name: "Too Fast to Die",
    description: "You dodged 500 enemy attacks with your party members.",
    hidden: false,
  },
  "13_TheDoomTrader": {
    name: "Doom Trader",
    description: "You performed 500 critical hits with your party members.",
    hidden: false,
  },
  "14_TheBreezeOfPain": {
    name: "Fear Not Obliteration",
    description: "You killed an enemy with 100 damage dealt by one attack.",
    hidden: false,
  },
  "15_Pentakill": {
    name: "Pentakill",
    description: "You killed 5 enemies with one attack.",
    hidden: false,
  },
  "16_TheRise": {
    name: "The Rise",
    description: "You gained a second-tier archetype.",
    hidden: false,
  },
  "17_TheExemplar": {
    name: "Exemplar",
    description: "You gained a third-tier archetype.",
    hidden: false,
  },
  "18_TheRookieSkipper": {
    name: "Rookie Skipper",
    description: "You won your first void combat.",
    hidden: false,
  },
  "19_TheVoidWolf": { name: "Void Wolf", description: "You won 10 void combats.", hidden: false },
  "20_PurgeTheUnclean": {
    name: "Purge the Unclean",
    description:
      "You destroyed at least one ship of every enemy fleet (pirates, Chaos, Asuryani, Drukhari, Necrons).",
    hidden: false,
  },
  "21_PreciseDefense": {
    name: "Precise Defence",
    description: "You destroyed 30 torpedoes.",
    hidden: false,
  },
  "22_PerfectTiming": {
    name: "Perfect Timing",
    description:
      "You restarted the shields on your flagship and received no damage to the hull while doing so.",
    hidden: false,
  },
  "23_DynastyRestored": {
    name: "The Dynasty Restored",
    description: "You reclaimed 5 colonies of the von Valancius dynasty.",
    hidden: false,
  },
  "24_TheHighrise": {
    name: "Highrise",
    description: "You completed a colony project of the highest tier.",
    hidden: false,
  },
  "25_DynastyProspers": {
    name: "The Dynasty Prospers",
    description: "You completed the highest-tier colony project on 5 of your colonies.",
    hidden: false,
  },
  "26_MasterOfTheTrade": {
    name: "Master of Trade",
    description: "You completed 20 contracts.",
    hidden: false,
  },
  "27_UncoverTheIce": {
    name: "Uncover the Ice",
    description: "You melted the ice planet.",
    hidden: false,
  },
  "28_TheLightOfAstronomicon": {
    name: "Light of the Astronomican",
    description: "You charted a new path through the warp from one system to another.",
    hidden: false,
  },
  "29_NoStoneUnturned": {
    name: "No Stone Unturned",
    description: "You visited all the systems in the Koronus Expanse.",
    hidden: false,
  },
  "30_The GreatestExploration": {
    name: "Greatest Exploration",
    description: "You scanned all available worlds.",
    hidden: false,
  },
  "31_DontTouchThis": {
    name: "Don't Touch This",
    description:
      "Playing on Daring difficulty or above, you did not let the Chaos Spawn consume any cultists at the end of the Prologue.",
    hidden: false,
  },
  "32_AviationSaviour": {
    name: "Aviation Saviour",
    description:
      "Playing on Daring difficulty or above, you did not let any shuttles be destroyed at the end of Chapter 1.",
    hidden: false,
  },
  "33_TzeentchCleaning": {
    name: "Cleаning Out the Tzeentch",
    description: "You killed the Daemon of Tzeentch in the sewers under the Upperway.",
    hidden: false,
  },
  "34_CuriosityIsNotAVice": {
    name: "Curiosity Is Not a Vice",
    description: "You visited half of the optional locations.",
    hidden: false,
  },
  "35_DontStopTheExploration": {
    name: "Don't Stop the Exploration",
    description: "You visited all optional locations.",
    hidden: false,
  },
  "36_TheAdventurousArchaelogist": {
    name: "Adventurous Archaeologist ",
    description: "You solved all the puzzles at the unidentified ruins.",
    hidden: false,
  },
  "37_TheSirenicalDiplomat": {
    name: "Silver-Tongued Diplomat",
    description: "You prevented 7 combats through dialogue.",
    hidden: false,
  },
  "38_ThoseWhoAreAboutToDieSaluteYou": {
    name: "Those Who Are About to Die Salute You",
    description:
      "You let the Khymerae tear apart all the gladiators in the first battle in the Commorragh arena.",
    hidden: false,
  },
  "39_FullyPrepared": {
    name: "Fully Prepared",
    description:
      "You used stimms to remove all debuffs from the Rogue Trader before meeting Malice.",
    hidden: false,
  },
  "40_PreserveTheArchitecture": {
    name: "Preserve the Architecture",
    description:
      "You killed a defiler without destroying any of the 4 plasma batteries strengthening it.",
    hidden: false,
  },
  "41_TheJungleHeat": {
    name: "Jungle Heat",
    description: "You resolved the crisis on Janus.",
    hidden: false,
  },
  "42_TheIronJudgement": {
    name: "Iron Judgement",
    description: "You decided the fate of Kiava Gamma.",
    hidden: false,
  },
  "43_ThereIsNoPlaceLikeHome": {
    name: "No Place Like Home",
    description: "You secured Dargonus.",
    hidden: false,
  },
  "44_OrdosHolyWork": {
    name: "Work of the Holy Ordos",
    description: "You handed over Idira, Yrliet, and Marazhai to the Inquisition.",
    hidden: false,
  },
  "45_ThePolygloth": {
    name: "Polyglot",
    description: "You learned the Necron language.",
    hidden: false,
  },
  "46_ASpark": { name: "A Spark", description: "You started a romance.", hidden: false },
  "47_AFlame": { name: "A Flame", description: "You found your true love.", hidden: false },
  "48_TheUnexpectedCompany": {
    name: "Unexpected Company",
    description: "You recruited a secret companion.",
    hidden: false,
  },
  "49_HowDidItAllEnd": {
    name: "How Did It All End?",
    description: "You raised your own abomination.",
    hidden: false,
  },
  "50_Whodunit": {
    name: "Whodunit?",
    description: "You discovered the truth about Theodora's death.",
    hidden: false,
  },
  "51_AmendsToTheDead": {
    name: "Amends to the Dead",
    description: "You wore the Halo Device.",
    hidden: false,
  },
  "52_TheGoldenFrog": {
    name: "Frog Trader",
    description: "You found a gold xeno-idol.",
    hidden: true,
  },
  "53_GardensOfMadness": {
    name: "Enraged Dragon",
    description: "You drove Marazhai mad at the governor's camp.",
    hidden: true,
  },
  "54_ThisIsAJobForLordCaptain": {
    name: "This Is a Job for the Lord Captain!",
    description: "You stepped willingly into sewage on Footfall.",
    hidden: true,
  },
  "55_ReturningTheBoots": {
    name: "Returning the Boots",
    description: "You returned the boots in Chapter 3.",
    hidden: true,
  },
  "56_ThoroughInvestigation": {
    name: "Thorough Investigation",
    description: "You investigated the secret bunker in the distress signal zone.",
    hidden: true,
  },
  "57_TheBurningHeritage": {
    name: "Burning Inheritance",
    description: "You gave the inheritance to the girl at the old pirate's funeral.",
    hidden: true,
  },
  "58_KneeDeepInChaos": {
    name: "Knee-Deep in Chaos",
    description: "You surrendered Eufrates II to Chaos.",
    hidden: true,
  },
  "59_ThePossessedShip": {
    name: "The Possessed Ship",
    description: "You discovered the truth about Nomos.",
    hidden: true,
  },
  "60_NotSoBottomlessPit": {
    name: "The Not-So-Bottomless Pit",
    description: "You subdued the Pit.",
    hidden: true,
  },
  "61_TheScourge": {
    name: "Sweet Perdition",
    description: "You obtained Sweet Perdition.",
    hidden: true,
  },
  "62_TheInvisibleBureaucracy": {
    name: "Invisible Bureaucracy",
    description: "You completed Jae's second quest without being spotted.",
    hidden: true,
  },
  "63_YouShouldGoToAnotherWindow": {
    name: "Thank You for Waiting",
    description: "You queued patiently with the commoners in Jae's second quest.",
    hidden: true,
  },
  "64_TheOathToStars": {
    name: "Oath to the Stars",
    description: "You swore allegiance to the C'Tan.",
    hidden: true,
  },
  "65_TheImperialRoute": {
    name: "Imperial Route",
    description: "You tried to reach the Imperium.",
    hidden: true,
  },
  "66_TheDeepestConviction": {
    name: "Deepest Conviction",
    description:
      "You completed the game with any Conviction: Zealot on Daring difficulty or above.",
    hidden: false,
  },
  "68_ThisThroneIsMine": {
    name: "This Is My Throne!",
    description: "You defeated the Genestealer Cult on your voidship.",
    hidden: true,
  },
  "69_DeathWhisperedYourName": {
    name: "Death Has Whispered Your Name",
    description: "You defeated the vision of the Undying One.",
    hidden: true,
  },
  "70_VoidShadows": {
    name: "Void Shadows",
    description: "You dispelled the shadows in the void.",
    hidden: false,
  },
  "71_ThisIsFine": {
    name: "This Is Fine",
    description:
      "You defeated the ship's confessor without letting the Rogue Trader suffer any damage.",
    hidden: false,
  },
  "72_DeathWaltz": {
    name: "Death Waltz",
    description: "You killed 3 enemies in one turn using the Death Waltz ability.",
    hidden: false,
  },
  "73_DontTouchMyPsykers": {
    name: "Stay Away From My Psykers!",
    description: "You saved all Astropaths during the telepathic ritual.",
    hidden: false,
  },
  "74_LetEvilDestroyItself": {
    name: "Malum Se Ipsum Devorat",
    description: "You forced the Magus to kill himself with his own attack.",
    hidden: false,
  },
  "75_TheTrolleyProblem": {
    name: "Trolley Problem",
    description: "You saved Captain Klein on the freight line.",
    hidden: false,
  },
  "76_Itchy!": {
    name: "It Itches!",
    description:
      "You caught a suspicious rash on the freight line and did not cure it by the end of the game.",
    hidden: false,
  },
  "77_OneAmongThePoor": {
    name: "At Home Among the Poor",
    description: "You successfully mingled with people of much lower rank.",
    hidden: false,
  },
  "78_BestPilots": {
    name: "Best Pilots in the Sector",
    description: "You destroyed 4 ships using attack crafts.",
    hidden: false,
  },
  "79_SpaceTactician": {
    name: "Tactician on a Galactic Scale",
    description: "You made effective use of every special zone in void battles at least once.",
    hidden: false,
  },
  "80_SecretsOfChurch": {
    name: "Mysteries of the Ecclesiarchy",
    description: "You uncovered all the secrets of the voidship shrine.",
    hidden: true,
  },
  "81_YouHaveBeenWarned": {
    name: "You Were Warned",
    description: "You performed the telepathic ritual with Idira as your assistant.",
    hidden: false,
  },
  "82_MatterForLordCaptain": {
    name: "This Task Is for the Lord Captain Only",
    description: "You were self-sufficient when dealing with the blood bath mystery.",
    hidden: false,
  },
  "83_FlagshipBlood": {
    name: "To Become the Flagship's Blood",
    description: "You became a spinner of the Bloodspun Web.",
    hidden: false,
  },
  "84_MindYourHead": {
    name: "Mind Your Head",
    description: "You were less than precise with heavy machinery.",
    hidden: false,
  },
  "85_Slumlord": {
    name: "Slumdog Overlord",
    description: "You decided the fate of the freight line of your voidship.",
    hidden: false,
  },
  "86_WellDeservedRest": {
    name: "Well-Deserved Rest",
    description: "You took a bath with every available companion.",
    hidden: false,
  },
  "87_CredulityIsNotAVice": {
    name: "Fool Me Once",
    description: "You were a little too easy to convince.",
    hidden: true,
  },
  "67_ThereIsOnlyWar": {
    name: '"There Is Only War..."',
    description: "You completed the game in Grim Darkness mode.",
    hidden: false,
  },
  "88_Lex_Imperialis": {
    name: "Lex Imperialis",
    description: "You experienced the full force of the Lex Imperialis and survived.",
    hidden: false,
  },
  "89_The_Thrill_of_the_Game": {
    name: "Thrill of the Game",
    description: "You found all the impostors.",
    hidden: false,
  },
  "90_Of_course_I_know_what_Im_doing!": {
    name: "Of Course I Know What I'm Doing!",
    description: "You personally got into the tank.",
    hidden: true,
  },
  "91_Pack_animal": {
    name: "Pack Animal",
    description: "You collected 4 different familiars at the same time.",
    hidden: true,
  },
  "92_Rogue_Trader_One_Piece": {
    name: "Rogue Trader, One Item",
    description: "You received a complete inventory of the Rogue Trader.",
    hidden: false,
  },
  "93_Who_Let_This_Dog_Out!?": {
    name: "Release the Hound!",
    description:
      "On Daring difficulty or above, the Cyber-Mastiff bit at least 7 different enemies in one turn.",
    hidden: false,
  },
  "94_Pet_the_dog": {
    name: "Pet the Dog",
    description: "You successfully petted Glaito.",
    hidden: false,
  },
  "95_Family_secret": {
    name: "Family Secret",
    description: "You discovered the identity of the watcher of Leethus.",
    hidden: true,
  },
  "96_Tank_you!": {
    name: "Tank You!",
    description: "You hit at least 7 enemies with a single shot from a tank.",
    hidden: false,
  },
  "97_Royal_Feast": {
    name: "Royal Feast",
    description: "You successfully ate all three dishes on Thassera.",
    hidden: false,
  },
  "98_Thorough_audit": {
    name: "Thorough Audit",
    description: "You poked your nose into all the available containers on Leethus.",
    hidden: false,
  },
  "99_Good_as_new": {
    name: "Not a Scratch",
    description: "You boarded the Heartless without destroying any of its compartments.",
    hidden: false,
  },
  "101_One_step_ahead": {
    name: "One Step Ahead",
    description: "You assembled all the evidence to expose the conspiracy.",
    hidden: true,
  },
  "102_Im_the_captain_here!": {
    name: "I'm the Captain Here!",
    description: "You defeated the captain of the Heartless.",
    hidden: false,
  },
  "103_Valuable_Player": {
    name: "Valuable Player",
    description:
      "On Daring difficulty or above, you used Obstruct Vision to kill at least 3 enemies in one fight.",
    hidden: false,
  },
  "104_A_Little_Too_Crowded": {
    name: "A Little Too Crowded",
    description:
      "On Daring difficulty or above, you had at least 15 creatures at once in the Extrapolation area.",
    hidden: false,
  },
  "105_Friendly_Warp_Fire": {
    name: "Friendly Warp-Fire",
    description:
      'On Daring difficulty or above, you "accidentally" knocked out a companion in the Warp Relay area.',
    hidden: false,
  },
  "106_I_rest_my_case": {
    name: "The Defence Rests",
    description: "You answered all accusations in the Palace of Justice.",
    hidden: true,
  },
  "107_Collateral_Damage": {
    name: "Collateral Damage",
    description: "You knocked out your companion with a tank shot.",
    hidden: false,
  },
  "108_Open_Sesame": {
    name: "A Slight Sting",
    description: "You embraced pain and activated a xeno-artefact on the Heartless.",
    hidden: true,
  },
  "109_Infinite_Museion": {
    name: "Infinite Museion",
    description: "You survived the machinations of Trazyn the Infinite.",
    hidden: false,
  },
  "110_Righteous_Act": {
    name: "Blood Feud",
    description: "You handed Seberian over to the Inquisition in the time loop.",
    hidden: true,
  },
  "111_Family_Comes_First": {
    name: "Family Ties",
    description: "You helped Seberian to victory in the time loop.",
    hidden: true,
  },
  "112_Von_Valancius_Was_Here": {
    name: "Ancestral Traces",
    description: "You found the secret study of Seberian von Valancius.",
    hidden: true,
  },
  "113_Patron_Of_Arts": {
    name: "Deal of the Century",
    description: "You gave Seberian von Valancius and Nomos to Trazyn the Infinite.",
    hidden: true,
  },
  "114_Main_Exhibit": {
    name: "Main Exhibit",
    description:
      "You fell into the trap of Trazyn the Infinite and became a permanent exhibit in his collection.",
    hidden: true,
  },
  "115_Oops": {
    name: "Do Not Press",
    description: "You activated the xenodevice in the hardlight lab.",
    hidden: false,
  },
  "116_Experimenter": {
    name: "Full Force",
    description: "You used galvanisation on augments in every slot.",
    hidden: false,
  },
  "117_Friend_From_Machine": {
    name: "The Ones We Left Behind",
    description: "You decided Nuncius's fate.",
    hidden: true,
  },
  "118_Blessed_And_Beast": {
    name: "United Front",
    description: "You earned the respect of both Vedka and Izdrig at the same time.",
    hidden: false,
  },
  "119_Temporal_Victory": {
    name: "Frontier Conqueror",
    description: "You completed Zarkov's colony chronicle.",
    hidden: false,
  },
  "120_Skilled_Gardener": {
    name: "Weed Killer",
    description:
      "On Daring difficulty or above, you killed the Drover without destroying its shoots.",
    hidden: false,
  },
  "121_Ever_Get_A_Feeling_Of_Deja_Vu": {
    name: "Déjà Vu",
    description: "You tried to approach the Chronomancer 3 times in 1 round.",
    hidden: false,
  },
  "122_All_Included": {
    name: "Full Work-Up",
    description: "You upgraded the Implantation Throne in the Sector Bionica to the maximum level.",
    hidden: false,
  },
  "123_Thoughtful_Visitor": {
    name: "History Buff",
    description: "You looked at all the exhibits in the Museion.",
    hidden: true,
  },
  "124_Die_But_Not_Now": {
    name: "Hero of Zarkov",
    description:
      "On Daring difficulty or above, you saved everyone in the settlement during the Flayers' attack.",
    hidden: true,
  },
  "125_Save_Scumming": {
    name: "Not in the Spirit!",
    description:
      "On Daring difficulty or above, you broke the Chronomancer's obelisk before its first activation.",
    hidden: false,
  },
  "126_Emergency_Defrosting": {
    name: "Emergency Defrost",
    description:
      "On Daring difficulty or above, you smashed the ice blocks on Amsanct using only generator overload.",
    hidden: false,
  },
  "127_Plasteel_Man": {
    name: "Praise the Omnissiah",
    description: "You used every augmentation slot on your character.",
    hidden: false,
  },
  "128_Suicide_Squad": {
    name: "Atonement for the One",
    description: "You sent Batoshski or Dunawski on a doomed mission.",
    hidden: false,
  },
  "129_Consistency_Is_The_Key_To_Quality": {
    name: "Clear Vision",
    description: "You did not deviate in your management of the Sector Bionica.",
    hidden: false,
  },
  "130_Flayer_Temples_Puzzle": {
    name: "Historical Excavation",
    description: "You solved the puzzle in the lost tomb on Zarkov.",
    hidden: false,
  },
  "131_Oil_Platforms_Puzzle": {
    name: "Promethium Master",
    description: "You solved the puzzle on Tirkuaz-4.",
    hidden: false,
  },
  "132_Museions_Puzzle": {
    name: "Vandal",
    description: "You solved the puzzle in the Museion.",
    hidden: false,
  },
  "133_Manual_Breathing": {
    name: "Breathe Deep",
    description:
      "On Daring difficulty or above, you took no damage from gas when fighting the soldiers of Krieg.",
    hidden: false,
  },
  "134_The_Xenos_Wont_Escape_Anymore": {
    name: "Kill the Xenos!",
    description: "On Daring difficulty or above, you destroyed the Aeldari ship in Zarkov's orbit.",
    hidden: false,
  },
  "135_Dont_Mind_Me": {
    name: "Help Is Not Coming",
    description:
      "On Daring difficulty or above, you killed the Tech-Priests before they could reinforce the Defiler.",
    hidden: false,
  },
  "136_The_Everchanging_Malevolence": {
    name: "The Name of the Beast",
    description: "You discovered the daemon's true name.",
    hidden: true,
  },
  "137_Cartographer": {
    name: "Cartographer of the Damned",
    description: "You visited every point of interest on the Processional of the Damned map.",
    hidden: false,
  },
  "138_Death_to_the_heretics": {
    name: "Death to Heretics!",
    description: "You executed all the heretics aboard the Spear of Baal.",
    hidden: false,
  },
  "139_Spot_the_Difference": {
    name: "Seeing Is Deceiving",
    description: "You discovered every illusion in the Teleportarium. ",
    hidden: false,
  },
  // Steam spells this id with a Cyrillic "С"; the game's blueprint, which we match on, with a Latin one.
  "140_Catching_Faith": {
    name: "Faith in Safe Hands",
    description: "You obtained a Blood Angels relic.",
    hidden: false,
  },
  "141_Sacrifice_your_love": {
    name: "Love Demands Sacrifice",
    description: "While romancing Stella, you helped turn her into a daemonhost.",
    hidden: true,
  },
  "142_Armed_with_knowledge": {
    name: "They Say There's a Place...",
    description: "You found every mention of the Processional of the Damned in the main game.",
    hidden: true,
  },
  "143_Mad_Drip": {
    name: "Clothes Make the Maniac",
    description:
      "You assembled a full party where each member is wearing an item related to their insanity.",
    hidden: false,
  },
  "144_Paths_of_Madness": {
    name: "A Kaleidoscope of Insanity",
    description: "You witnessed every companion's insanity.",
    hidden: false,
  },
  "145_Tired_of_Toxic_Relationships": {
    name: "The Kindest Soul",
    description: "You dealt no damage to Stella while attacking Lucius.",
    hidden: false,
  },
  "146_Innocent_lamb": {
    name: "The Wicked Lamb",
    description: "You completed the profane ritual and devoured Lucius's body.",
    hidden: true,
  },
  "147_Did_I_Ever_Tell_You_the_Definition": {
    name: "Have I Told You the Definition of Insanity? ",
    description: "You used Insanity Abilities 30 times.",
    hidden: false,
  },
  "148_Love_is_patient_love_is_kind": {
    name: "True Devotion",
    description: "You completed Stella's romance. ",
    hidden: false,
  },
  "149_Demon_purge": {
    name: "See You in a Thousand Years",
    description: "You banished the daemon to the warp. ",
    hidden: false,
  },
  "150_Boarding_in_the_Procession": {
    name: "All Hands to Boarding Stations!",
    description:
      "You seized control of a ship in the Processional of the Damned and turned its guns on the pirates.",
    hidden: false,
  },
  "151_Airspace_Violation": {
    name: "No-Fly Zone",
    description: "You avoided every Heldrake cone attack during the battle.",
    hidden: false,
  },
  "152_The_Emperors_Heavy_Hand": {
    name: "The Emperor's Heavy Hand",
    description:
      "You convinced Stella to overcome adversity by following the doctrines of the Imperium.",
    hidden: false,
  },
  "153_Are_these_really_toys": {
    name: "Are These Really Toys?",
    description: "You collected every toy on the Ark Extremis.",
    hidden: false,
  },
  "154_Bookworm": {
    name: "Bookworm",
    description: "You solved the book puzzle aboard the Void Hound.",
    hidden: false,
  },
  "155_Explosive_Discharge": {
    name: "Easing the Tension",
    description: "You destroyed the Wasp Assault Walker before it could engage in combat.",
    hidden: true,
  },
};
