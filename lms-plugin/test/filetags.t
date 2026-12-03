#!/usr/bin/perl
# Tags from the music files (item 157; FileTags.pm): ROONALBUMTAG, STYLE at the album, ROONTRACKTAG, MOOD, GROUPING,
# TAGS at the track, and the owner's own fields; a value split at ";"; laid into the tags document as the file's.
use strict;
use warnings;
use FindBin;

my ($pass, $fail) = (0, 0);
sub ok { my ($label, $cond) = @_; if ($cond) { $pass++; print "  [PASS] $label\n" } else { $fail++; print "  [FAIL] $label\n" } }
sub is_deeply { my ($label, $got, $want) = @_; require JSON::PP; my $j = JSON::PP->new->canonical; my ($g, $w) = ($j->encode($got), $j->encode($want)); ok($label, $g eq $w); print "     got  $g\n     want $w\n" if $g ne $w }

BEGIN {
	unshift @INC, sub { my (undef, $f) = @_; return unless $f =~ m{^Plugins/MallardHelper/(.+)$}; open(my $fh, '<', "$FindBin::Bin/../MallardHelper/$1") or return; return $fh };
}
require Plugins::MallardHelper::FileTags;
my $F = 'Plugins::MallardHelper::FileTags';
my $key = \&Plugins::MallardHelper::Favourites::keyFor;

print "Field lists\n";
is_deeply('the defaults', $F->can('fieldsOf')->({}), { ROONALBUMTAG => 'album', STYLE => 'album', ROONTRACKTAG => 'track', MOOD => 'track', GROUPING => 'track', TAGS => 'track' });
is_deeply('typed: upper case, each once, nonsense left out', $F->can('names')->('roonalbumtag, Occasion; occasion  b@d COMMENT'), [qw(ROONALBUMTAG OCCASION COMMENT)]);
is_deeply('a field in both lists is the album\'s', $F->can('fieldsOf')->({ fileTagsAlbum => ['MOOD'], fileTagsTrack => ['mood', 'X_MINE'] }), { MOOD => 'album', X_MINE => 'track' });
is_deeply('an empty list reads nothing at that level', $F->can('fieldsOf')->({ fileTagsAlbum => [], fileTagsTrack => [] }), {});
ok('on unless switched off', $F->can('enabledIn')->({}) && $F->can('enabledIn')->({ fileTags => 1 }) && !$F->can('enabledIn')->({ fileTags => 0 }) && !$F->can('enabledIn')->({ fileTags => 'false' }));

print "A file's values\n";
my $tags = { TITLE => 'Intro', ROONTRACKTAG => 'Late night; Gym;late NIGHT', Mood => ['Calm', 'Dreamy;  calm '], roonalbumtag => 'Sunday', STYLE => 'Shoegaze', COMMENT => 'no' };
is_deeply('split at ";", tidied, each once, any case of the field', $F->can('valuesOf')->($tags, 'ROONTRACKTAG'), ['Late night', 'Gym']);
is_deeply('many values of a field', $F->can('valuesOf')->($tags, 'MOOD'), ['Calm', 'Dreamy']);
is_deeply('a field the file hasn\'t', $F->can('valuesOf')->($tags, 'GROUPING'), []);
is_deeply('both levels from the defaults', $F->can('readOf')->($tags, $F->can('fieldsOf')->({})),
	{ album => ['Sunday', 'Shoegaze'], track => ['Calm', 'Dreamy', 'Late night', 'Gym'] });
is_deeply('a long value is cut as a tag is', $F->can('valuesOf')->({ TAGS => 'x' x 60 }, 'TAGS'), ['x' x 40]);

print "Into the tags document\n";
my @recs = (
	{ offset => 1, id => '10', title => 'OK Computer', subtitle => 'Radiohead' },
	{ offset => 2, id => '11', title => 'OK Computer (Remastered)', subtitle => 'Radiohead', versionOf => 1 },
	{ offset => 3, id => '20', title => 'The Wall', subtitle => 'Pink Floyd', partIds => ['21', '20'] },
);
my $ix = { records => \@recs, byOffset => { map { ($_->{offset} => $_) } @recs } };
my %lists = (
	10 => [{ id => 100, title => 'Airbag' }, { id => 101, title => 'Paranoid Android' }],
	11 => [{ id => 110, title => 'Airbag' }],
	21 => [{ id => 210, title => 'In the Flesh?' }, { id => 211, title => 'Outro' }],
	20 => [{ id => 200, title => 'Hey You' }, { id => 201, title => 'Outro' }],
);
my $rows = $F->can('fold')->($ix, { 11 => ['Late night'], 10 => ['Rock'], 20 => ['Rock'], 99 => ['Ghost'] },
	{ 101 => { album => 10, tags => ['Gym'] }, 201 => { album => 20, tags => ['Sad'] }, 999 => { album => 99, tags => ['x'] } }, sub { $lists{ $_[0] } || [] });
my $ok = $key->('OK Computer', 'Radiohead'); my $wall = $key->('The Wall', 'Pink Floyd');
is_deeply('a copy\'s album tags go to its main album; a merged set\'s part to the set; unknown albums left out', $rows->{albums},
	[{ key => $ok, title => 'OK Computer', artist => 'Radiohead', tags => ['Rock', 'Late night'] }, { key => $wall, title => 'The Wall', artist => 'Pink Floyd', tags => ['Rock'] }]);
my $keys = Plugins::MallardHelper::Tags::trackKeys($wall, ['In the Flesh?', 'Outro', 'Hey You', 'Outro']);
is_deeply('a track keyed by its place in the whole set (the second Outro)', [ map { $_->{key} } @{ $rows->{tracks} } ],
	[ Plugins::MallardHelper::Tags::trackKeys($ok, ['Airbag', 'Paranoid Android'])->[1], $keys->[3] ]);
ok('the track row names it', $rows->{tracks}[0]{title} eq 'Paranoid Android' && $rows->{tracks}[0]{album} eq 'OK Computer');

my $doc = Plugins::MallardHelper::Tags::docOf({ albums => [{ key => $ok, title => 'OK Computer', artist => 'Radiohead', tags => ['rock', 'Mine'] }],
	artists => [{ key => 'low', name => 'Low', tags => ['LATE NIGHT'] }], tracks => [] });
my $m = $F->can('merge')->($doc, $rows);
is_deeply('the album wears both, spelled as the document spells them; the file\'s marked', $m->{albums}[0],
	{ key => $ok, title => 'OK Computer', artist => 'Radiohead', tags => ['rock', 'Mine', 'LATE NIGHT'], file => ['rock', 'LATE NIGHT'] });
ok('a row only the files make is added, in the document\'s spelling', $m->{albums}[1]{key} eq $wall && "@{ $m->{albums}[1]{file} }" eq 'rock');
ok('tracks too', @{ $m->{tracks} } == 2 && $m->{tracks}[1]{file}[0] eq 'Sad');
ok('artists untouched, the document not changed', $m->{artists}[0]{tags}[0] eq 'LATE NIGHT' && !exists $doc->{albums}[0]{file} && @{ $doc->{albums}[0]{tags} } == 2);
my $list = Plugins::MallardHelper::Tags::listAll($m);
my ($rock) = grep { $_->{name} eq 'rock' } @$list;
ok('listed once, counted with the files\' albums', $rock && $rock->{count} == 2);
is_deeply('nothing from the files: the document as it was', $F->can('merge')->($doc, { albums => [], tracks => [] }), { %$doc });

print "\n$pass passed, $fail failed\n";
exit($fail ? 1 : 0);
